import type { OwnerControlPlaneDependencies } from "./ownerControlPlane.ts";
import { portraitConsentVersion, portraitPublicBucket, portraitPublicName, validPortraitUpload } from "./teacherPortraitContract.ts";
import { republishSnapshot } from "./contentPublication.ts";

// Wave B, slice B4 (Owner 29/11): the teacher's portrait. The teacher uploads a small square JPEG into the private bucket through a
// one-time signed URL; size and type are read back from Storage, never trusted from the client. The Owner opens it through a
// 5-minute signed URL and approves it like profile text. Only then is it copied, under a random name, into the public bucket, and
// the snapshot names it only after the database recorded that copy. Every call goes to a service-only RPC that re-checks the actor.
type Server = ReturnType<OwnerControlPlaneDependencies["clients"]>["server"];
type Result = { status: number; body: Record<string, unknown> };

const privateBucket = "teacher-private";
const openSeconds = 300;
const allowedKeys: Record<string, string[]> = {
  portrait_read: ["action"],
  portrait_begin: ["action", "size", "consentVersion"],
  portrait_finish: ["action", "portraitId"],
  portrait_delete: ["action", "portraitId"],
  portrait_open: ["action", "portraitId"],
  owner_portrait_read: ["action", "teacherId"],
  owner_portraits_pending: ["action"],
  owner_portrait_decide: ["action", "teacherId", "portraitId", "decision", "note"],
  owner_portrait_publish: ["action", "teacherId", "portraitId"],
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const privatePath = (v: unknown) => typeof v === "string" && /^portraits\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/.test(v) ? v : null;
const publicPath = (v: unknown) => typeof v === "string" && portraitPublicName.test(v) ? v : null;
const isPath = (p: string | null): p is string => p !== null;

const named = new Set(["invalid_portrait", "consent_required", "portrait_not_found", "upload_mismatch", "invalid_decision", "teacher_not_found", "invalid_request"]);
const forbidden = new Set(["owner_access_required", "active_teacher_required", "self_review_not_allowed", "portrait_access_required", "content_review_access_required"]);
function failure(error: { code?: string; message?: string } | null): Result {
  const code = error?.code, message = error?.message ?? "";
  if (code === "PT409") return { status: 409, body: { error: "portrait_conflict" } };
  if (code === "PT429") return { status: 429, body: { error: "portrait_limit_reached" } };
  if (code === "42501") return { status: 403, body: { error: forbidden.has(message) ? message : "portrait_access_required" } };
  if (code === "22023") return { status: message === "portrait_not_found" || message === "teacher_not_found" ? 404 : 400, body: { error: named.has(message) ? message : "invalid_portrait" } };
  return { status: 503, body: { error: "portrait_result_uncertain" } };
}
const asPublisher = (s: Server) => s as unknown as Parameters<typeof republishSnapshot>[0];
const unavailable: Result = { status: 503, body: { error: "portrait_storage_unavailable" } };

// Removes files, then takes them off the cleanup queue. Best effort: a path stays queued until Storage confirmed its removal.
async function removeFiles(server: Server, actor: string, bucket: string, paths: string[]): Promise<boolean> {
  if (!paths.length) return true;
  const files = server.storage?.from(bucket);
  if (!files?.remove) return false;
  try {
    const { error } = await files.remove(paths);
    if (error) return false;
    const done = await server.rpc("mcy_portrait_cleanup_done", { p_actor_id: actor, p_bucket: bucket, p_paths: paths });
    return !done.error;
  } catch { return false; }
}

// Copies the approved private file to its public name, records the copy, then rebuilds the learner snapshot. Each step can be
// repeated: a copy that already exists counts as done and the database call is idempotent.
async function publish(server: Server, actor: string, teacherId: string, id: string, from: string, to: string): Promise<{ published: boolean; snapshotSynced?: boolean }> {
  const files = server.storage?.from(privateBucket);
  if (!files?.copy) return { published: false };
  try {
    const copied = await files.copy(from, to, { destinationBucket: portraitPublicBucket });
    const exists = copied.error && (String((copied.error as { statusCode?: unknown }).statusCode) === "409" || /exists/i.test(copied.error.message ?? ""));
    if (copied.error && !exists) return { published: false };
    const done = await server.rpc("mcy_owner_teacher_portrait_published", { p_actor_id: actor, p_teacher_id: teacherId, p_id: id });
    if (done.error || !plain(done.data)) return { published: false };
  } catch { return { published: false }; }
  return { published: true, snapshotSynced: await republishSnapshot(asPublisher(server), "mcy_content_snapshot", actor) };
}

// The Owner's visit also empties the removal queue a little (deleted, replaced or removed portraits, deleted accounts).
export async function sweep(server: Server, actor: string) {
  try {
    const queued = await server.rpc("mcy_owner_portrait_cleanup_claim", { p_actor_id: actor });
    if (queued.error || !plain(queued.data) || !Array.isArray(queued.data.items)) return;
    const items = queued.data.items.filter(plain);
    await removeFiles(server, actor, privateBucket, items.filter(i => i.bucket === privateBucket).map(i => privatePath(i.path)).filter(isPath));
    await removeFiles(server, actor, portraitPublicBucket, items.filter(i => i.bucket === portraitPublicBucket).map(i => publicPath(i.path)).filter(isPath));
  } catch { /* stays queued */ }
}

export async function handleTeacherPortraits(payload: Record<string, unknown>, actor: string, server: Server): Promise<Result | null> {
  const action = payload.action;
  if (typeof action !== "string" || !(action in allowedKeys)) return null;
  if (Object.keys(payload).some(k => !allowedKeys[action].includes(k))) return { status: 400, body: { error: "invalid_request" } };
  const files = server.storage?.from(privateBucket);

  if (action === "portrait_read") {
    const { data, error } = await server.rpc("mcy_teacher_portrait_read", { p_actor_id: actor });
    return error || !plain(data) || !Array.isArray(data.items) ? failure(error) : { status: 200, body: { items: data.items } };
  }
  if (action === "portrait_begin") {
    if (payload.consentVersion !== portraitConsentVersion) return { status: 400, body: { error: "consent_required" } };
    if (!validPortraitUpload("image/jpeg", payload.size)) return { status: 400, body: { error: "invalid_portrait" } };
    if (!files?.createSignedUploadUrl) return unavailable;
    const { data, error } = await server.rpc("mcy_teacher_portrait_begin", { p_actor_id: actor, p_size: payload.size, p_consent_version: payload.consentVersion });
    if (error || !plain(data)) return failure(error);
    const path = privatePath(data.path);
    if (!path || typeof data.id !== "string" || !path.startsWith(`portraits/${actor}/`)) return failure(null);
    const signed = await files.createSignedUploadUrl(path);
    if (signed.error || !signed.data?.token) return unavailable;
    return { status: 200, body: { id: data.id, path, token: signed.data.token, bucket: privateBucket } };
  }
  if (action === "owner_portraits_pending") {
    const { data, error } = await server.rpc("mcy_owner_teacher_portraits_pending", { p_actor_id: actor });
    if (error || !plain(data) || !Array.isArray(data.items)) return failure(error);
    await sweep(server, actor);
    return { status: 200, body: { items: data.items, unpublished: Array.isArray(data.unpublished) ? data.unpublished : [] } };
  }
  if (action === "owner_portrait_read") {
    if (typeof payload.teacherId !== "string" || !uuid.test(payload.teacherId)) return { status: 400, body: { error: "invalid_request" } };
    const { data, error } = await server.rpc("mcy_owner_teacher_portrait_read", { p_actor_id: actor, p_teacher_id: payload.teacherId });
    return error || !plain(data) || !Array.isArray(data.items) ? failure(error) : { status: 200, body: { teacher_id: data.teacher_id, items: data.items } };
  }

  const id = payload.portraitId;
  if (typeof id !== "string" || !uuid.test(id)) return { status: 400, body: { error: "invalid_request" } };

  if (action === "portrait_finish") {
    if (!files?.list) return unavailable;
    const listed = await files.list(`portraits/${actor}`, { limit: 2, search: id });
    if (listed.error) return unavailable;
    const file = listed.data?.find(x => x.name === id);
    if (!file) return { status: 400, body: { error: "upload_missing" } };
    const size = file.metadata?.size, mime = file.metadata?.mimetype;
    if (!validPortraitUpload(mime, size)) {
      // Too large or not a JPEG: the file goes; the row stays "uploading" and counts against the day's quota.
      if (files.remove) await files.remove([`portraits/${actor}/${id}`]);
      return { status: 400, body: { error: "upload_mismatch" } };
    }
    const { data, error } = await server.rpc("mcy_teacher_portrait_finish", { p_actor_id: actor, p_id: id, p_size: size, p_mime: mime });
    if (error || !plain(data)) return failure(error);
    // A portrait still waiting is withdrawn; its file goes now when Storage allows, otherwise on the Owner's next visit.
    const old = Array.isArray(data.superseded) ? data.superseded.map(privatePath).filter(isPath).filter(p => p.startsWith(`portraits/${actor}/`)) : [];
    await removeFiles(server, actor, privateBucket, old);
    return { status: 200, body: { receipt: { id: data.id, status: data.status, unchanged: data.unchanged === true } } };
  }
  if (action === "portrait_delete") {
    const { data, error } = await server.rpc("mcy_teacher_portrait_delete", { p_actor_id: actor, p_id: id });
    if (error || !plain(data)) return failure(error);
    // A shown portrait leaves the teacher page first, then its files are removed.
    const snapshotSynced = data.was_shown === true ? await republishSnapshot(asPublisher(server), "mcy_teacher_snapshot_refresh", actor) : undefined;
    const priv = privatePath(data.path), pub = publicPath(data.public_path);
    const privGone = priv ? await removeFiles(server, actor, privateBucket, [priv]) : true;
    const pubGone = pub ? await removeFiles(server, actor, portraitPublicBucket, [pub]) : true;
    return { status: 200, body: { receipt: { id: data.id, fileRemoved: privGone && pubGone }, ...(snapshotSynced === undefined ? {} : { snapshotSynced }) } };
  }
  if (action === "portrait_open") {
    if (!files) return unavailable;
    const { data, error } = await server.rpc("mcy_teacher_portrait_open", { p_actor_id: actor, p_id: id });
    if (error || !plain(data)) return failure(error);
    const path = privatePath(data.path);
    if (!path) return failure(null);
    const signed = await files.createSignedUrls([path], openSeconds);
    const url = signed.data?.[0]?.signedUrl;
    if (signed.error || !url || signed.data?.[0]?.error) return unavailable;
    return { status: 200, body: { url, expiresIn: openSeconds } };
  }

  if (typeof payload.teacherId !== "string" || !uuid.test(payload.teacherId)) return { status: 400, body: { error: "invalid_request" } };
  const teacherId = payload.teacherId;
  if (action === "owner_portrait_publish") {
    // Retry of a copy that did not finish: the database answers only for an approved portrait not yet confirmed.
    const { data, error } = await server.rpc("mcy_owner_teacher_portrait_unpublished", { p_actor_id: actor, p_teacher_id: teacherId, p_id: id });
    if (error || !plain(data)) return failure(error);
    const from = privatePath(data.path), to = publicPath(data.public_path);
    if (!from || !to) return failure(null);
    return { status: 200, body: { receipt: { id }, ...(await publish(server, actor, teacherId, id, from, to)) } };
  }
  // owner_portrait_decide
  const note = payload.note === undefined || payload.note === null ? "" : payload.note;
  const decision = payload.decision;
  if (typeof note !== "string" || /[<>]/.test(note) || (decision !== "approved" && decision !== "not_approved" && decision !== "removed")
    || (decision === "approved" && note.trim().length > 500) || (decision !== "approved" && (note.trim().length < 1 || note.trim().length > 1000))) {
    return { status: 400, body: { error: "invalid_decision" } };
  }
  const { data, error } = await server.rpc("mcy_owner_teacher_portrait_decide", { p_actor_id: actor, p_teacher_id: teacherId, p_id: id, p_decision: decision, p_note: note.trim() });
  if (error || !plain(data)) return failure(error);
  if (decision === "not_approved") return { status: 200, body: { receipt: { id, status: data.status } } };
  const pub = publicPath(data.public_path);
  if (decision === "removed") {
    const snapshotSynced = await republishSnapshot(asPublisher(server), "mcy_content_snapshot", actor);
    const fileRemoved = pub ? await removeFiles(server, actor, portraitPublicBucket, [pub]) : true;
    return { status: 200, body: { receipt: { id, status: data.status, fileRemoved }, snapshotSynced } };
  }
  const from = privatePath(data.path);
  if (!from || !pub) return { status: 200, body: { receipt: { id, status: data.status }, published: false } };
  return { status: 200, body: { receipt: { id, status: data.status }, ...(await publish(server, actor, teacherId, id, from, pub)) } };
}
