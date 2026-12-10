import type { OwnerControlPlaneDependencies } from "./ownerControlPlane.ts";
import { certificateConsentVersion, validCertificate, validUpload } from "./teacherCertificateContract.ts";
import { republishSnapshot } from "./contentPublication.ts";
import { copyAndPublish, publicChoiceOf, publicFailure, sweepPublicFiles, validBlockNote } from "./teacherCertificatesPublic.ts";

// Wave B, slice B2 (Owner 29/11): yoga certificates in the private bucket teacher-private. The teacher uploads through a one-time
// signed URL; the size and type are read back from Storage, never trusted from the client. Only the Owner (or the teacher, for
// their own) opens a file, through a 5-minute signed URL. Every call goes to a service-only RPC that re-checks the actor.
type Server = ReturnType<OwnerControlPlaneDependencies["clients"]>["server"];
type Result = { status: number; body: Record<string, unknown> };

const bucket = "teacher-private";
const openSeconds = 300;
const allowedKeys: Record<string, string[]> = {
  certificates_read: ["action"],
  certificate_begin: ["action", "fields", "mime", "size", "consentVersion"],
  certificate_finish: ["action", "certificateId"],
  certificate_delete: ["action", "certificateId"],
  certificate_open: ["action", "certificateId"],
  owner_certificates_read: ["action", "teacherId"],
  owner_certificates_pending: ["action"],
  owner_certificate_decide: ["action", "teacherId", "certificateId", "decision", "note", "publicBlock"],
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const pathOf = (v: unknown) => typeof v === "string" && /^certificates\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/.test(v) ? v : null;

const named = new Set(["invalid_certificate", "consent_required", "certificate_not_found", "upload_mismatch", "invalid_decision", "teacher_not_found"]);
const forbidden = new Set(["owner_access_required", "active_teacher_required", "self_review_not_allowed", "certificate_access_required"]);
function failure(error: { code?: string; message?: string } | null): Result {
  const code = error?.code, message = error?.message ?? "";
  if (code === "PT409") return { status: 409, body: { error: "certificate_conflict" } };
  if (code === "PT429") return { status: 429, body: { error: "certificate_limit_reached" } };
  if (code === "42501") return { status: 403, body: { error: forbidden.has(message) ? message : "certificate_access_required" } };
  if (code === "22023") return { status: message === "certificate_not_found" || message === "teacher_not_found" ? 404 : 400, body: { error: named.has(message) ? message : "invalid_certificate" } };
  return { status: 503, body: { error: "certificate_result_uncertain" } };
}
const asPublisher = (s: Server) => s as unknown as Parameters<typeof republishSnapshot>[0];
const unavailable: Result = { status: 503, body: { error: "certificate_storage_unavailable" } };

// Removes queued files (deleted certificates or accounts). Best effort: a path stays queued until Storage confirms removal.
async function sweep(server: Server, actor: string, paths: string[]) {
  const files = server.storage?.from(bucket);
  if (!paths.length || !files?.remove) return;
  const { error } = await files.remove(paths);
  if (!error) await server.rpc("mcy_storage_cleanup_done", { p_actor_id: actor, p_paths: paths });
}

// LC3: after an account was deleted the database queued its private certificate files; the Owner's execute empties that queue.
export async function sweepOwnerCertificateFiles(server: Server, actor: string): Promise<void> {
  try {
    const queued = await server.rpc("mcy_owner_storage_cleanup_claim", { p_actor_id: actor });
    if (!queued.error && plain(queued.data) && Array.isArray(queued.data.paths)) await sweep(server, actor, queued.data.paths.filter(p => pathOf(p)) as string[]);
  } catch { /* stays queued */ }
}

export async function handleTeacherCertificates(payload: Record<string, unknown>, actor: string, server: Server): Promise<Result | null> {
  const action = payload.action;
  if (typeof action !== "string" || !(action in allowedKeys)) return null;
  if (Object.keys(payload).some(k => !allowedKeys[action].includes(k))) return { status: 400, body: { error: "invalid_request" } };
  const files = server.storage?.from(bucket);

  if (action === "certificates_read") {
    const { data, error } = await server.rpc("mcy_teacher_certificates_read", { p_actor_id: actor });
    return error || !plain(data) || !Array.isArray(data.items) ? failure(error) : { status: 200, body: data };
  }
  if (action === "certificate_begin") {
    if (payload.consentVersion !== certificateConsentVersion) return { status: 400, body: { error: "consent_required" } };
    if (!validCertificate(payload.fields) || !validUpload(payload.mime, payload.size)) return { status: 400, body: { error: "invalid_certificate" } };
    if (!files?.createSignedUploadUrl) return unavailable;
    const f = payload.fields;
    const { data, error } = await server.rpc("mcy_teacher_certificate_begin", { p_actor_id: actor, p_title: f.title, p_issuer: f.issuer,
      p_issued_year: f.issuedYear, p_verify_url: f.verifyUrl, p_mime: payload.mime, p_size: payload.size, p_consent_version: payload.consentVersion });
    if (error || !plain(data)) return failure(error);
    const path = pathOf(data.path);
    if (!path || typeof data.id !== "string") return failure(null);
    const signed = await files.createSignedUploadUrl(path);
    if (signed.error || !signed.data?.token) return unavailable;
    return { status: 200, body: { id: data.id, path, token: signed.data.token, bucket } };
  }
  if (action === "owner_certificates_pending") {
    const { data, error } = await server.rpc("mcy_owner_teacher_certificates_pending", { p_actor_id: actor });
    if (error || !plain(data) || !Array.isArray(data.items)) return failure(error);
    const queued = await server.rpc("mcy_owner_storage_cleanup_claim", { p_actor_id: actor });
    if (!queued.error && plain(queued.data) && Array.isArray(queued.data.paths)) {
      try { await sweep(server, actor, queued.data.paths.filter(p => pathOf(p)) as string[]); } catch { /* stays queued */ }
    }
    return { status: 200, body: { items: data.items } };
  }
  if (action === "owner_certificates_read") {
    if (typeof payload.teacherId !== "string" || !uuid.test(payload.teacherId)) return { status: 400, body: { error: "invalid_request" } };
    const { data, error } = await server.rpc("mcy_owner_teacher_certificates_read", { p_actor_id: actor, p_teacher_id: payload.teacherId });
    return error || !plain(data) || !Array.isArray(data.items) ? failure(error) : { status: 200, body: data };
  }

  const id = payload.certificateId;
  if (typeof id !== "string" || !uuid.test(id)) return { status: 400, body: { error: "invalid_request" } };

  if (action === "certificate_finish") {
    if (!files?.list) return unavailable;
    const listed = await files.list(`certificates/${actor}`, { limit: 2, search: id });
    const file = listed.data?.find(x => x.name === id);
    if (listed.error) return unavailable;
    if (!file) return { status: 400, body: { error: "upload_missing" } };
    const size = file.metadata?.size, mime = file.metadata?.mimetype;
    if (!validUpload(mime, size)) {
      // Larger than allowed or a type the bucket should have refused: remove it; the row stays "uploading" and expires from the quota.
      if (files.remove) await files.remove([`certificates/${actor}/${id}`]);
      return { status: 400, body: { error: "upload_mismatch" } };
    }
    const { data, error } = await server.rpc("mcy_teacher_certificate_finish", { p_actor_id: actor, p_id: id, p_size: size, p_mime: mime });
    return error || !plain(data) ? failure(error) : { status: 200, body: { receipt: data } };
  }
  if (action === "certificate_delete") {
    // Slice C2: the old delete RPC only reports the ✓ badge, so ask first whether the teacher was showing this certificate.
    const choice = await publicChoiceOf(server, actor, id);
    const { data, error } = await server.rpc("mcy_teacher_certificate_delete", { p_actor_id: actor, p_id: id });
    if (error || !plain(data)) return failure(error);
    const path = pathOf(data.path);
    let removed = false;
    try {
      if (path && files?.remove) {
        const r = await files.remove([path]);
        if (!r.error) { await server.rpc("mcy_storage_cleanup_done", { p_actor_id: actor, p_paths: [path] }); removed = true; }
      }
    } catch { /* stays queued; the Owner's next certificate list removes it */ }
    // Slice B3: a badge that turned off leaves the public file at once (the refresh returns only the Owner's public snapshot).
    const badge = plain(data.badge) ? data.badge : null;
    // Slice C2: a certificate that was shown (or whose state is unknown) leaves the learner file first, then its public copy is removed.
    const snapshotSynced = (badge && badge.on === false) || choice !== "private" ? await republishSnapshot(asPublisher(server), "mcy_teacher_snapshot_refresh", actor) : undefined;
    const publicSweep = choice === "private" ? undefined : await sweepPublicFiles(server, actor);
    return { status: 200, body: { receipt: { id: data.id, fileRemoved: removed }, badge: data.badge ?? null, ...(snapshotSynced === undefined ? {} : { snapshotSynced }),
      ...(publicSweep ? { publicFilesRemoved: publicSweep.removed } : {}) } };
  }
  if (action === "certificate_open") {
    if (!files) return unavailable;
    const { data, error } = await server.rpc("mcy_teacher_certificate_open", { p_actor_id: actor, p_id: id });
    if (error || !plain(data)) return failure(error);
    const path = pathOf(data.path);
    if (!path) return failure(null);
    const signed = await files.createSignedUrls([path], openSeconds);
    const url = signed.data?.[0]?.signedUrl;
    if (signed.error || !url || signed.data?.[0]?.error) return unavailable;
    return { status: 200, body: { url, mime: data.mime ?? null, expiresIn: openSeconds } };
  }
  // owner_certificate_decide
  const note = payload.note === undefined || payload.note === null ? "" : payload.note;
  if (typeof payload.teacherId !== "string" || !uuid.test(payload.teacherId)) return { status: 400, body: { error: "invalid_request" } };
  if (typeof note !== "string" || /[<>]/.test(note) || !["accepted", "not_accepted", "revoked"].includes(payload.decision as string)
    || (payload.decision === "accepted" && (note.trim().length < 1 || note.trim().length > 500))
    || (payload.decision === "not_accepted" && (note.trim().length < 1 || note.trim().length > 1000))
    || (payload.decision === "revoked" && note.trim().length > 500)) {
    return { status: 400, body: { error: "invalid_decision" } };
  }
  // Slice C2 "accept but do not show publicly": the block is recorded BEFORE the acceptance, so a certificate the teacher already ticked
  // is never public, not even for a moment. If the acceptance then fails the block stays (the safe side) and the body says so.
  const block = payload.publicBlock;
  if (block !== undefined && (!plain(block) || Object.keys(block).some(k => k !== "note") || payload.decision !== "accepted" || !validBlockNote(block.note))) {
    return { status: 400, body: { error: "invalid_decision" } };
  }
  if (block !== undefined) {
    const blocked = await server.rpc("mcy_owner_teacher_certificate_public_decide", { p_actor_id: actor, p_teacher_id: payload.teacherId, p_certificate_id: id,
      p_allow: false, p_note: (block as { note: string }).note.trim() });
    if (blocked.error) return publicFailure(blocked.error);
  }
  const { data, error } = await server.rpc("mcy_owner_teacher_certificate_decide", { p_actor_id: actor, p_teacher_id: payload.teacherId,
    p_id: id, p_decision: payload.decision, p_note: note.trim() });
  if (error || !plain(data)) { const failed = failure(error); return block === undefined ? failed : { ...failed, body: { ...failed.body, publicBlockApplied: true } }; }
  // Slice B3: the badge on the teacher page follows the Owner's decision.
  const snapshotSynced = await republishSnapshot(asPublisher(server), "mcy_content_snapshot", actor);
  // Slice C2: accepting a certificate the teacher already ticked (and the Owner did not block) is the moment its public copy is made;
  // revoking retires the copy in the database, so the files it queued are removed now.
  let publicCopy: Awaited<ReturnType<typeof copyAndPublish>> | undefined, publicSweep: { removed: number } | undefined;
  if (payload.decision === "accepted" && block === undefined) publicCopy = await copyAndPublish(server, { actor, teacherId: payload.teacherId, certificateId: id, snapshotRpc: "mcy_content_snapshot" });
  if (payload.decision === "revoked" || block !== undefined) publicSweep = await sweepPublicFiles(server, actor);
  const copyBody = publicCopy === undefined ? {} : "published" in publicCopy ? { publicCopy } : { publicCopy: { published: false, reason: String(publicCopy.body.error) } };
  return { status: 200, body: { receipt: data, snapshotSynced, ...copyBody, ...(block === undefined ? {} : { publicBlocked: true }), ...(publicSweep ? { publicFilesRemoved: publicSweep.removed } : {}) } };
}
