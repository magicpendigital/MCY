import type { OwnerControlPlaneDependencies } from "./ownerControlPlane.ts";
import { validProfile } from "./teacherProfileContract.ts";
import { republishSnapshot } from "./contentPublication.ts";

// Wave B, slice B1 (Owner 29/11): the teacher's profile and the Owner's decision on it. Each action is a thin, validated call to a
// service-only RPC that re-checks the verified actor (an active teacher for their own profile, the Owner for the rest). Only an
// approval republishes the learner snapshot (slice B3), so the teacher page shows the newly approved text.
type Server = ReturnType<OwnerControlPlaneDependencies["clients"]>["server"];
type Result = { status: number; body: Record<string, unknown> };

const allowedKeys: Record<string, string[]> = {
  profile_read: ["action"],
  profile_save: ["action", "payload", "expectedRevision"],
  profile_submit: ["action", "expectedRevision"],
  profile_save_send: ["action", "payload", "expectedRevision"],
  profile_status: ["action"],
  owner_profile_status: ["action", "teacherId"],
  owner_profile_read: ["action", "teacherId"],
  owner_profiles_pending: ["action"],
  owner_profile_decide: ["action", "teacherId", "seq", "decision", "note"],
  owner_internal_save: ["action", "teacherId", "ownerNote", "inviteReason", "expectedRevision"],
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const sentStates = new Set(["incomplete", "limit_reached", "same_as_shown", "withdrawn", "already_waiting", "sent"]);
const statusShape = (d: unknown) => plain(d) && plain(d.profile) && typeof d.profile.state === "string" && typeof d.page_live === "boolean"
  && Number.isInteger(d.live_courses) && plain(d.certificates) && typeof d.portrait === "string";
const natural = (v: unknown, min: number) => Number.isInteger(v) && (v as number) >= min && (v as number) <= 1_000_000;

// Database messages that are safe to name to the caller; anything else is an uncertain result the client must not retry blindly.
const named = new Set(["profile_incomplete", "profile_unchanged", "teacher_not_found", "invalid_decision", "invalid_note", "invalid_profile"]);
const forbidden = new Set(["owner_access_required", "active_teacher_required", "self_review_not_allowed"]);
function failure(error: { code?: string; message?: string } | null): Result {
  const code = error?.code, message = error?.message ?? "";
  if (code === "PT409") return { status: 409, body: { error: "profile_conflict" } };
  if (code === "PT429") return { status: 429, body: { error: "profile_limit_reached" } };
  if (code === "42501") return { status: 403, body: { error: forbidden.has(message) ? message : "profile_access_required" } };
  if (code === "22023") return { status: message === "teacher_not_found" ? 404 : 400, body: { error: named.has(message) ? message : "invalid_profile" } };
  return { status: 503, body: { error: "profile_result_uncertain" } };
}

export async function handleTeacherProfile(payload: Record<string, unknown>, actor: string, server: Server): Promise<Result | null> {
  const action = payload.action;
  if (typeof action !== "string" || !(action in allowedKeys)) return null;
  if (Object.keys(payload).some(k => !allowedKeys[action].includes(k))) return { status: 400, body: { error: "invalid_request" } };

  if (action === "profile_read") {
    const { data, error } = await server.rpc("mcy_teacher_profile_read", { p_actor_id: actor });
    return error || !plain(data) || !Array.isArray(data.versions) ? failure(error) : { status: 200, body: data };
  }
  if (action === "profile_save") {
    if (!natural(payload.expectedRevision, 0) || !validProfile(payload.payload, false)) return { status: 400, body: { error: "invalid_profile" } };
    const { data, error } = await server.rpc("mcy_teacher_profile_save", { p_actor_id: actor, p_payload: payload.payload, p_expected_revision: payload.expectedRevision });
    return error || !plain(data) ? failure(error) : { status: 200, body: { receipt: data } };
  }
  if (action === "profile_submit") {
    if (!natural(payload.expectedRevision, 1)) return { status: 400, body: { error: "invalid_request" } };
    const { data, error } = await server.rpc("mcy_teacher_profile_submit", { p_actor_id: actor, p_expected_revision: payload.expectedRevision });
    return error || !plain(data) ? failure(error) : { status: 200, body: { receipt: data, published: false } };
  }
  // Fix B5 (Owner 1/12): saving is sending. One call saves the draft and, when it is complete, sends it to the Owner.
  if (action === "profile_save_send") {
    if (!natural(payload.expectedRevision, 0) || !validProfile(payload.payload, false)) return { status: 400, body: { error: "invalid_profile" } };
    const { data, error } = await server.rpc("mcy_teacher_profile_save_send", { p_actor_id: actor, p_payload: payload.payload, p_expected_revision: payload.expectedRevision });
    return error || !plain(data) || !Number.isInteger(data.revision) || !sentStates.has(data.sent as string) ? failure(error) : { status: 200, body: { receipt: data, published: false } };
  }
  if (action === "profile_status") {
    const { data, error } = await server.rpc("mcy_teacher_profile_status", { p_actor_id: actor, p_teacher_id: null });
    return error || !statusShape(data) ? failure(error) : { status: 200, body: { status: data } };
  }
  if (action === "owner_profiles_pending") {
    const { data, error } = await server.rpc("mcy_owner_teacher_profiles_pending", { p_actor_id: actor });
    return error || !plain(data) || !Array.isArray(data.items) ? failure(error) : { status: 200, body: { items: data.items } };
  }
  if (typeof payload.teacherId !== "string" || !uuid.test(payload.teacherId)) return { status: 400, body: { error: "invalid_request" } };
  if (action === "owner_profile_read") {
    const { data, error } = await server.rpc("mcy_owner_teacher_profile_read", { p_actor_id: actor, p_teacher_id: payload.teacherId });
    return error || !plain(data) || !Array.isArray(data.versions) ? failure(error) : { status: 200, body: data };
  }
  if (action === "owner_profile_status") {
    const { data, error } = await server.rpc("mcy_teacher_profile_status", { p_actor_id: actor, p_teacher_id: payload.teacherId });
    return error || !statusShape(data) ? failure(error) : { status: 200, body: { status: data } };
  }
  if (action === "owner_profile_decide") {
    const note = payload.note === undefined || payload.note === null ? null : payload.note;
    if (!natural(payload.seq, 1) || (payload.decision !== "approved" && payload.decision !== "changes_requested")
      || (note !== null && (typeof note !== "string" || note.length > 1000))
      || (payload.decision === "changes_requested" && (typeof note !== "string" || note.trim().length < 1))) {
      return { status: 400, body: { error: "invalid_decision" } };
    }
    const { data, error } = await server.rpc("mcy_owner_teacher_profile_decide", {
      p_actor_id: actor, p_teacher_id: payload.teacherId, p_seq: payload.seq, p_decision: payload.decision, p_note: note,
    });
    if (error || !plain(data)) return failure(error);
    if (payload.decision !== "approved") return { status: 200, body: { receipt: data, published: false } };
    return { status: 200, body: { receipt: data, snapshotSynced: await republishSnapshot(server as unknown as Parameters<typeof republishSnapshot>[0], "mcy_content_snapshot", actor) } };
  }
  // owner_internal_save
  if (typeof payload.ownerNote !== "string" || payload.ownerNote.length > 2000 || typeof payload.inviteReason !== "string"
    || payload.inviteReason.length > 500 || /[<>]/.test(payload.inviteReason) || !natural(payload.expectedRevision, 0)) {
    return { status: 400, body: { error: "invalid_note" } };
  }
  const { data, error } = await server.rpc("mcy_owner_teacher_internal_save", {
    p_actor_id: actor, p_teacher_id: payload.teacherId, p_owner_note: payload.ownerNote, p_invite_reason: payload.inviteReason,
    p_expected_revision: payload.expectedRevision,
  });
  return error || !plain(data) ? failure(error) : { status: 200, body: { receipt: data } };
}
