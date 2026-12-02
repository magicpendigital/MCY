import type { OwnerControlPlaneDependencies } from "./ownerControlPlane.ts";
import {
  certificateOriginalPath, certificatePublicBucket, certificatePublicCleanupBatch, certificatePublicConsentVersion, certificatePublicName,
  certificatePublicSources, certificateRedactedPath, matchesFileSignature, publicMimeOfName, readPublicItems, validUpload,
} from "./teacherCertificateContract.ts";
import { republishSnapshot } from "./contentPublication.ts";

// Slice C2 (Owner 2/12): showing a yoga certificate on the teacher page. The teacher ticks "show" per certificate; once the Owner
// accepted it and did not block it, this module copies the chosen file from the private bucket teacher-private to a random name in
// the public bucket teacher-certificates-public and only then lets the snapshot name it. Untick, block, revoke and delete leave the
// snapshot first (the database does that in the same transaction, the snapshot is rebuilt right after) and the public file is removed
// after. Every call goes to a service-only RPC that re-checks the actor; the actor always comes from the token, never the body.
// NOT applied or deployed (legal question Q2 is open): nothing here runs against staging until the Owner asks.
type Server = ReturnType<OwnerControlPlaneDependencies["clients"]>["server"];
type Result = { status: number; body: Record<string, unknown> };
type SnapshotRpc = "mcy_content_snapshot" | "mcy_teacher_snapshot_refresh";

const privateBucket = "teacher-private";
const openSeconds = 300;
const sweepRounds = 5;
const allowedKeys: Record<string, string[]> = {
  certificate_public_read: ["action"],
  certificate_public_set: ["action", "certificateId", "show", "source", "consentVersion"],
  certificate_public_retry: ["action", "certificateId"],
  certificate_redacted_begin: ["action", "certificateId", "mime", "size"],
  certificate_redacted_finish: ["action", "certificateId", "path"],
  certificate_redacted_open: ["action", "certificateId"],
  certificate_public_cleanup: ["action"],
  owner_certificate_public_read: ["action", "teacherId"],
  owner_certificate_public_decide: ["action", "teacherId", "certificateId", "allow", "note"],
  owner_certificate_public_retry: ["action", "teacherId", "certificateId"],
  owner_certificate_redacted_open: ["action", "certificateId"],
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const asPublisher = (s: Server) => s as unknown as Parameters<typeof republishSnapshot>[0];
const unavailable: Result = { status: 503, body: { error: "certificate_storage_unavailable" } };

const named = new Set(["invalid_certificate", "consent_required", "certificate_not_found", "upload_mismatch", "invalid_decision", "teacher_not_found",
  "invalid_request", "redacted_file_required"]);
const forbidden = new Set(["owner_access_required", "active_teacher_required", "self_review_not_allowed", "certificate_access_required"]);
// Same codes as the certificate handler (42501 forbidden, 22023 invalid or missing, PT409 conflict, PT429 quota); a message that is not
// on a list is never echoed.
export function publicFailure(error: { code?: string; message?: string } | null): Result {
  const code = error?.code, message = error?.message ?? "";
  if (code === "PT409") return { status: 409, body: { error: "certificate_conflict" } };
  if (code === "PT429") return { status: 429, body: { error: "certificate_limit_reached" } };
  if (code === "42501") return { status: 403, body: { error: forbidden.has(message) ? message : "certificate_access_required" } };
  if (code === "22023") return { status: message === "certificate_not_found" || message === "teacher_not_found" ? 404 : 400, body: { error: named.has(message) ? message : "invalid_certificate" } };
  return { status: 503, body: { error: "certificate_result_uncertain" } };
}

/** The note the Owner leaves when blocking a certificate from learners' view: the database requires 1 to 500 characters and no angle brackets. */
export const validBlockNote = (note: unknown): note is string => typeof note === "string" && note.trim().length >= 1 && note.trim().length <= 500 && !/[<>]/.test(note);

// Removes the public files the database queued (retired copies), then confirms. A teacher claims only their own, the Owner any; at
// most 20 paths per call. Best effort: a path stays queued until Storage confirmed its removal, so a failure is never reported as done.
export async function sweepPublicFiles(server: Server, actor: string): Promise<{ removed: number } | undefined> {
  const files = server.storage?.from(certificatePublicBucket);
  if (!files?.remove) return undefined;
  let removed = 0;
  try {
    for (let round = 0; round < sweepRounds; round++) {
      const claim = await server.rpc("mcy_certificate_public_cleanup_claim", { p_actor_id: actor });
      if (claim.error || !plain(claim.data) || !Array.isArray(claim.data.paths)) break;
      const paths = claim.data.paths.filter((p): p is string => typeof p === "string" && certificatePublicName.test(p)).slice(0, certificatePublicCleanupBatch);
      if (!paths.length) break;
      const gone = await files.remove(paths);
      if (gone.error) break;
      const done = await server.rpc("mcy_certificate_public_cleanup_done", { p_actor_id: actor, p_paths: paths });
      if (done.error || !plain(done.data) || typeof done.data.removed !== "number" || done.data.removed < 1) break;
      removed += done.data.removed;
      if (claim.data.paths.length < certificatePublicCleanupBatch) break;
    }
  } catch { /* stays queued */ }
  return { removed };
}

// Reads only the first bytes of a stored file. Storage metadata says what a file claims to be; this says what it is.
async function readHead(server: Server, path: string): Promise<Uint8Array | null> {
  const files = server.storage?.from(privateBucket);
  if (!files?.download) return null;
  const { data, error } = await files.download(path);
  if (error || !data) return null;
  const blob = data as unknown as { slice?: (start: number, end?: number) => { arrayBuffer?: () => Promise<ArrayBuffer> } };
  const part = typeof blob.slice === "function" ? blob.slice(0, 16) : null;
  return part && typeof part.arrayBuffer === "function" ? new Uint8Array(await part.arrayBuffer()) : null;
}

export type CopyOutcome = { published: boolean; state?: string; reason?: string; snapshotSynced?: boolean };
// Asks the database what to copy, copies it, records the copy, then rebuilds the learner snapshot. Each step can be repeated: a copy
// that already exists counts as done and every database call is idempotent. The database answers "copy" only while the certificate is
// accepted, ticked, not blocked and the page is shown, so calling this at the wrong time copies nothing.
export async function copyAndPublish(server: Server, input: { actor: string; teacherId: string; certificateId: string; snapshotRpc: SnapshotRpc }): Promise<CopyOutcome | Result> {
  const { actor, teacherId, certificateId, snapshotRpc } = input;
  const files = server.storage?.from(privateBucket);
  const planned = await server.rpc("mcy_certificate_public_plan", { p_actor_id: actor, p_certificate_id: certificateId });
  if (planned.error || !plain(planned.data)) return publicFailure(planned.error);
  const plan = planned.data;
  if (plan.action !== "copy") return { published: false, state: typeof plan.state === "string" ? plan.state : undefined };
  const from = plan.from_path, to = plan.public_path, mime = plan.mime;
  // Never trust the plan blindly: the source must be this teacher's own private file, the target a random public name of the same type.
  if (typeof from !== "string" || !(certificateOriginalPath.test(from) || certificateRedactedPath.test(from)) || !from.startsWith(`certificates/${teacherId}/`)
    || typeof to !== "string" || !certificatePublicName.test(to) || typeof mime !== "string" || publicMimeOfName(to) !== mime) return publicFailure(null);
  if (!files?.copy) return unavailable;
  try {
    const head = await readHead(server, from);
    if (!head) return unavailable;
    if (!matchesFileSignature(mime, head)) return { published: false, state: "copying", reason: "certificate_file_invalid" };
    const copied = await files.copy(from, to, { destinationBucket: certificatePublicBucket });
    const exists = copied.error && (String((copied.error as { statusCode?: unknown }).statusCode) === "409" || /exists/i.test(copied.error.message ?? ""));
    if (copied.error && !exists) return { published: false, state: "copying", reason: "copy_failed" };
    const done = await server.rpc("mcy_certificate_public_published", { p_actor_id: actor, p_certificate_id: certificateId, p_public_path: to });
    if (done.error?.code === "PT409") {
      // Retired while we copied (untick, block, revoke, delete): the file we just made must not stay public.
      await removeOwnCopy(server, actor, to);
      return { published: false, reason: "withdrawn" };
    }
    if (done.error || !plain(done.data)) return { published: false, state: "copying", reason: "record_failed" };
    const state = typeof done.data.state === "string" ? done.data.state : undefined;
    if (done.data.snapshot_changed !== true) return { published: true, state };
    return { published: true, state, snapshotSynced: await republishSnapshot(asPublisher(server), snapshotRpc, actor) };
  } catch { return { published: false, state: "copying", reason: "copy_failed" }; }
}

async function removeOwnCopy(server: Server, actor: string, name: string) {
  try {
    const files = server.storage?.from(certificatePublicBucket);
    if (!files?.remove) return;
    const gone = await files.remove([name]);
    if (!gone.error) await server.rpc("mcy_certificate_public_cleanup_done", { p_actor_id: actor, p_paths: [name] });
  } catch { /* stays queued */ }
}

/** Before a certificate is deleted: was the teacher showing it? The old delete RPC only reports the ✓ badge. "unknown" means rebuild anyway. */
export async function publicChoiceOf(server: Server, actor: string, certificateId: string): Promise<"public" | "private" | "unknown"> {
  try {
    const { data, error } = await server.rpc("mcy_teacher_certificate_public_read", { p_actor_id: actor });
    const items = !error && plain(data) ? readPublicItems(data.items) : null;
    if (!items) return "unknown";
    const item = items.find(i => i.certificate_id === certificateId);
    return item && (item.show || item.state === "shown") ? "public" : "private";
  } catch { return "unknown"; }
}

const isOutcome = (r: CopyOutcome | Result): r is CopyOutcome => "published" in r;

async function signRedacted(server: Server, actor: string, role: "teacher" | "owner", certificateId: string): Promise<Result> {
  const files = server.storage?.from(privateBucket);
  if (!files) return unavailable;
  const { data, error } = await server.rpc("mcy_certificate_public_redacted_open", { p_actor_id: actor, p_certificate_id: certificateId });
  if (error || !plain(data)) return publicFailure(error);
  const path = data.path;
  if (typeof path !== "string" || !certificateRedactedPath.test(path) || (role === "teacher" && !path.startsWith(`certificates/${actor}/r-`))) return publicFailure(null);
  const signed = await files.createSignedUrls([path], openSeconds);
  const url = signed.data?.[0]?.signedUrl;
  if (signed.error || !url || signed.data?.[0]?.error) return unavailable;
  return { status: 200, body: { url, mime: typeof data.mime === "string" ? data.mime : null, expiresIn: openSeconds } };
}

export async function handleTeacherCertificatesPublic(payload: Record<string, unknown>, actor: string, server: Server): Promise<Result | null> {
  const action = payload.action;
  if (typeof action !== "string" || !(action in allowedKeys)) return null;
  if (Object.keys(payload).some(k => !allowedKeys[action].includes(k))) return { status: 400, body: { error: "invalid_request" } };
  const owner = action.startsWith("owner_");
  const files = server.storage?.from(privateBucket);
  const snapshotRpc: SnapshotRpc = owner ? "mcy_content_snapshot" : "mcy_teacher_snapshot_refresh";

  if (action === "certificate_public_read") {
    const { data, error } = await server.rpc("mcy_teacher_certificate_public_read", { p_actor_id: actor });
    const items = !error && plain(data) ? readPublicItems(data.items) : null;
    if (!items) return publicFailure(error);
    await sweepPublicFiles(server, actor);
    return { status: 200, body: { items } };
  }
  if (action === "certificate_public_cleanup") {
    const swept = await sweepPublicFiles(server, actor);
    return swept ? { status: 200, body: { removed: swept.removed } } : unavailable;
  }
  if (action === "owner_certificate_public_read") {
    if (typeof payload.teacherId !== "string" || !uuid.test(payload.teacherId)) return { status: 400, body: { error: "invalid_request" } };
    const { data, error } = await server.rpc("mcy_owner_teacher_certificate_public_read", { p_actor_id: actor, p_teacher_id: payload.teacherId });
    const items = !error && plain(data) ? readPublicItems(data.items) : null;
    if (!items) return publicFailure(error);
    await sweepPublicFiles(server, actor);
    return { status: 200, body: { teacher_id: payload.teacherId, items } };
  }

  const id = payload.certificateId;
  if (typeof id !== "string" || !uuid.test(id)) return { status: 400, body: { error: "invalid_request" } };

  if (action === "certificate_redacted_open") return signRedacted(server, actor, "teacher", id);
  if (action === "owner_certificate_redacted_open") return signRedacted(server, actor, "owner", id);

  if (action === "certificate_redacted_begin") {
    if (!validUpload(payload.mime, payload.size)) return { status: 400, body: { error: "invalid_certificate" } };
    if (!files?.createSignedUploadUrl) return unavailable;
    const { data, error } = await server.rpc("mcy_teacher_certificate_redacted_begin", { p_actor_id: actor, p_certificate_id: id, p_mime: payload.mime, p_size: payload.size });
    if (error || !plain(data)) return publicFailure(error);
    const path = data.path;
    if (typeof path !== "string" || !certificateRedactedPath.test(path) || !path.startsWith(`certificates/${actor}/r-`) || data.certificate_id !== id) return publicFailure(null);
    // Replacing the covered file retires the public copy made from the old one in the same transaction: learners stop seeing it
    // first (snapshot rebuilt), then its public file is removed. This runs before signing so a signing failure cannot leave the old copy up.
    const snapshotChanged = data.snapshot_changed === true;
    const snapshotSynced = snapshotChanged ? await republishSnapshot(asPublisher(server), snapshotRpc, actor) : undefined;
    const swept = snapshotChanged ? await sweepPublicFiles(server, actor) : undefined;
    const signed = await files.createSignedUploadUrl(path);
    if (signed.error || !signed.data?.token) return unavailable;
    return { status: 200, body: { certificateId: id, path, token: signed.data.token, bucket: privateBucket,
      ...(snapshotChanged ? { snapshotChanged, snapshotSynced } : {}), ...(swept ? { publicFilesRemoved: swept.removed } : {}) } };
  }
  if (action === "certificate_redacted_finish") {
    // The client echoes the path begin returned; the database does not take it, so it is checked against the registered path afterwards.
    const path = payload.path;
    if (typeof path !== "string" || !certificateRedactedPath.test(path) || !path.startsWith(`certificates/${actor}/r-`)) return { status: 400, body: { error: "invalid_request" } };
    if (!files?.list) return unavailable;
    const name = path.slice(`certificates/${actor}/`.length);
    const listed = await files.list(`certificates/${actor}`, { limit: 2, search: name });
    if (listed.error) return unavailable;
    const file = listed.data?.find(x => x.name === name);
    if (!file) return { status: 400, body: { error: "upload_missing" } };
    const size = file.metadata?.size, mime = file.metadata?.mimetype;
    if (!validUpload(mime, size)) {
      // Larger than allowed or a type the bucket should have refused: it goes; the teacher starts again (the quota counts the reservation).
      if (files.remove) await files.remove([path]);
      return { status: 400, body: { error: "upload_mismatch" } };
    }
    const { data, error } = await server.rpc("mcy_teacher_certificate_redacted_finish", { p_actor_id: actor, p_certificate_id: id, p_size: size, p_mime: mime });
    if (error || !plain(data)) return publicFailure(error);
    // The registered covered file must be the one just checked; the teacher's own open (no audit for a teacher) tells.
    const registered = await server.rpc("mcy_certificate_public_redacted_open", { p_actor_id: actor, p_certificate_id: id });
    if (registered.error || !plain(registered.data) || registered.data.path !== path) return { status: 409, body: { error: "certificate_conflict" } };
    return { status: 200, body: { receipt: { certificateId: id, unchanged: data.unchanged === true } } };
  }

  if (action === "certificate_public_set") {
    const show = payload.show;
    if (typeof show !== "boolean") return { status: 400, body: { error: "invalid_request" } };
    if (show) {
      if (payload.consentVersion !== certificatePublicConsentVersion) return { status: 400, body: { error: "consent_required" } };
      if (!(certificatePublicSources as readonly unknown[]).includes(payload.source)) return { status: 400, body: { error: "invalid_request" } };
    } else if (payload.source !== undefined || payload.consentVersion !== undefined) return { status: 400, body: { error: "invalid_request" } };
    const { data, error } = await server.rpc("mcy_teacher_certificate_public_set", { p_actor_id: actor, p_certificate_id: id, p_show: show,
      p_source: show ? payload.source : null, p_consent_version: show ? payload.consentVersion : null });
    if (error || !plain(data) || typeof data.state !== "string" || typeof data.snapshot_changed !== "boolean") return publicFailure(error);
    // A copy that left (untick, a different file chosen) leaves the learner file first; its public file is removed after.
    const snapshotSynced = data.snapshot_changed ? await republishSnapshot(asPublisher(server), snapshotRpc, actor) : undefined;
    const copy = show && data.state === "copying" ? await copyAndPublish(server, { actor, teacherId: actor, certificateId: id, snapshotRpc }) : undefined;
    const swept = await sweepPublicFiles(server, actor);
    return { status: 200, body: { receipt: { certificateId: id, state: data.state, snapshotChanged: data.snapshot_changed },
      ...(snapshotSynced === undefined ? {} : { snapshotSynced }), ...(copy === undefined ? {} : isOutcome(copy) ? { copy } : { copy: { published: false, reason: String(copy.body.error) } }),
      ...(swept ? { publicFilesRemoved: swept.removed } : {}) } };
  }

  // Retry of a copy that did not finish (Storage hiccup, record failure); the database answers "none" unless a copy is due.
  if (action === "certificate_public_retry" || action === "owner_certificate_public_retry") {
    let teacherId = actor;
    if (owner) {
      if (typeof payload.teacherId !== "string" || !uuid.test(payload.teacherId)) return { status: 400, body: { error: "invalid_request" } };
      teacherId = payload.teacherId;
    }
    const copy = await copyAndPublish(server, { actor, teacherId, certificateId: id, snapshotRpc });
    if (!isOutcome(copy)) return copy;
    return { status: 200, body: { copy } };
  }

  // owner_certificate_public_decide: "accepted but not shown publicly" (allow = false) or lift that block (allow = true).
  if (typeof payload.teacherId !== "string" || !uuid.test(payload.teacherId)) return { status: 400, body: { error: "invalid_request" } };
  const allow = payload.allow;
  if (typeof allow !== "boolean") return { status: 400, body: { error: "invalid_decision" } };
  if (allow ? (payload.note !== undefined && payload.note !== null && payload.note !== "") : !validBlockNote(payload.note)) return { status: 400, body: { error: "invalid_decision" } };
  const teacherId = payload.teacherId;
  const { data, error } = await server.rpc("mcy_owner_teacher_certificate_public_decide", { p_actor_id: actor, p_teacher_id: teacherId, p_certificate_id: id,
    p_allow: allow, p_note: allow ? "" : (payload.note as string).trim() });
  if (error || !plain(data) || typeof data.state !== "string" || typeof data.snapshot_changed !== "boolean") return publicFailure(error);
  const snapshotSynced = data.snapshot_changed ? await republishSnapshot(asPublisher(server), snapshotRpc, actor) : undefined;
  const copy = allow && data.state === "copying" ? await copyAndPublish(server, { actor, teacherId, certificateId: id, snapshotRpc }) : undefined;
  const swept = await sweepPublicFiles(server, actor);
  return { status: 200, body: { receipt: { certificateId: id, state: data.state, snapshotChanged: data.snapshot_changed },
    ...(snapshotSynced === undefined ? {} : { snapshotSynced }), ...(copy === undefined ? {} : isOutcome(copy) ? { copy } : { copy: { published: false, reason: String(copy.body.error) } }),
    ...(swept ? { publicFilesRemoved: swept.removed } : {}) } };
}
