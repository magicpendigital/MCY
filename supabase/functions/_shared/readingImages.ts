import type { OwnerControlPlaneDependencies } from "./ownerControlPlane.ts";
import { cleanJpeg } from "./readingImageFile.ts";
import { maxUploadBytes, maxUploadEdge, uploadPath, uploadsOf } from "./contentWorkspaceContract.ts";

// Images in a teacher's reading lesson (board BD-6). The teacher uploads a small JPEG into the private bucket through a one-time
// signed URL; the server then reads the file itself, strips capture metadata, measures and hashes it, and only then may a lesson
// version name it. The teacher and the Owner see it through 5-minute signed URLs. Nothing here makes an image public: that is the
// reading publication, after the Owner approved the version. Every database call goes to a service-only RPC that re-checks the actor.
type Server = ReturnType<OwnerControlPlaneDependencies["clients"]>["server"];
type Result = { status: number; body: Record<string, unknown> };

export const readingImageBucket = "teacher-private";
const openSeconds = 300;
const allowedKeys: Record<string, string[]> = {
  reading_image_begin: ["action", "size"],
  reading_image_finish: ["action", "imageId"],
  reading_image_urls: ["action", "itemId", "seq"],
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const itemId = /^[a-z0-9_-]{1,80}$/;
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const invalid: Result = { status: 400, body: { error: "invalid_image" } };
const unavailable: Result = { status: 503, body: { error: "reading_image_storage_unavailable" } };

function failure(error: { code?: string; message?: string } | null): Result {
  const code = error?.code, message = error?.message ?? "";
  if (code === "PT409") return { status: 409, body: { error: "content_conflict" } };
  if (code === "PT429") return { status: 429, body: { error: "reading_image_limit_reached" } };
  if (code === "42501") return { status: 403, body: { error: ["reading_images_disabled", "content_kind_not_allowed", "active_teacher_required"].includes(message) ? message : "content_access_required" } };
  if (code === "22023") return invalid;
  return { status: 503, body: { error: "content_result_uncertain" } };
}

// Drops images no lesson version names and removes queued files. Best effort: a path stays queued until Storage confirmed.
export async function sweepReadingImages(server: Server, actor: string): Promise<void> {
  try {
    const files = server.storage?.from(readingImageBucket);
    if (!files?.remove) return;
    const queued = await server.rpc("mcy_reading_image_sweep", { p_actor_id: actor });
    if (queued.error || !plain(queued.data) || !Array.isArray(queued.data.paths)) return;
    const paths = queued.data.paths.filter((p): p is string => typeof p === "string" && uploadPath.test(p));
    if (!paths.length) return;
    const gone = await files.remove(paths);
    if (!gone.error) await server.rpc("mcy_reading_image_sweep_done", { p_actor_id: actor, p_paths: paths });
  } catch { /* stays queued */ }
}

async function finish(server: Server, actor: string, id: string): Promise<Result> {
  const own = await server.rpc("mcy_reading_image_path", { p_actor_id: actor, p_id: id });
  if (own.error || !plain(own.data)) return failure(own.error);
  const path = own.data.path;
  if (typeof path !== "string" || !uploadPath.test(path) || !path.startsWith(`reading/${actor}/`)) return failure(null);
  const files = server.storage?.from(readingImageBucket);
  if (!files?.download || !files.upload || !files.remove) return unavailable;
  const stored = await files.download(path);
  if (stored.error || !stored.data?.arrayBuffer) return { status: 400, body: { error: "upload_missing" } };
  const source = new Uint8Array(await stored.data.arrayBuffer());
  const clean = source.length > maxUploadBytes ? null : cleanJpeg(source);
  if (!clean || clean.width > maxUploadEdge || clean.height > maxUploadEdge) {
    // Not a JPEG, too large or too big in pixels: the row and the file go now.
    await server.rpc("mcy_reading_image_reject", { p_actor_id: actor, p_id: id });
    await sweepReadingImages(server, actor);
    return { status: 400, body: { error: source.length > maxUploadBytes ? "reading_image_too_large" : "invalid_image" } };
  }
  const changed = clean.bytes.length !== source.length || clean.bytes.some((byte, i) => byte !== source[i]);
  if (changed) {
    const written = await files.upload(path, clean.bytes, { contentType: "image/jpeg", cacheControl: "0", upsert: true });
    if (written.error) return unavailable;
  }
  const digest = await crypto.subtle.digest("SHA-256", clean.bytes as unknown as ArrayBuffer);
  const sha256 = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
  const { data, error } = await server.rpc("mcy_reading_image_ready", { p_actor_id: actor, p_id: id, p_size: clean.bytes.length, p_sha256: sha256, p_width: clean.width, p_height: clean.height });
  if (error || !plain(data)) return failure(error);
  return { status: 200, body: { image: { id: `up-${id.replaceAll("-", "")}`, path, sha256, mime: "image/jpeg", width: clean.width, height: clean.height } } };
}

export async function handleReadingImages(payload: Record<string, unknown>, actor: string, server: Server): Promise<Result | null> {
  const action = payload.action;
  if (typeof action !== "string" || !Object.prototype.hasOwnProperty.call(allowedKeys, action)) return null;
  if (Object.keys(payload).some(k => !allowedKeys[action].includes(k))) return { status: 400, body: { error: "invalid_request" } };

  if (action === "reading_image_begin") {
    const size = payload.size;
    if (typeof size !== "number" || !Number.isInteger(size) || size < 1) return invalid;
    if (size > maxUploadBytes) return { status: 400, body: { error: "reading_image_too_large" } };
    await sweepReadingImages(server, actor);
    const { data, error } = await server.rpc("mcy_reading_image_begin", { p_actor_id: actor, p_size: size });
    if (error || !plain(data)) return failure(error);
    const path = data.path;
    if (typeof data.id !== "string" || !uuid.test(data.id) || typeof path !== "string" || !uploadPath.test(path) || !path.startsWith(`reading/${actor}/`)) return failure(null);
    const signed = await server.storage?.from(readingImageBucket).createSignedUploadUrl?.(path);
    if (!signed || signed.error || !signed.data?.token) return unavailable;
    return { status: 200, body: { id: data.id, path, token: signed.data.token, bucket: readingImageBucket } };
  }

  if (action === "reading_image_finish") {
    const id = payload.imageId;
    if (typeof id !== "string" || !uuid.test(id)) return { status: 400, body: { error: "invalid_request" } };
    try { return await finish(server, actor, id); } catch { return unavailable; }
  }

  // reading_image_urls: the version read proves the actor may see this lesson; only its own uploaded files are signed.
  if (typeof payload.itemId !== "string" || !itemId.test(payload.itemId) || typeof payload.seq !== "number" || !Number.isInteger(payload.seq) || payload.seq < 1) {
    return { status: 400, body: { error: "invalid_request" } };
  }
  const { data, error } = await server.rpc("mcy_content_read_version", { p_actor_id: actor, p_item_id: payload.itemId, p_seq: payload.seq });
  if (error || !plain(data) || !plain(data.payload)) return failure(error);
  const uploads = uploadsOf(data.payload).filter(m => typeof m.id === "string" && typeof m.path === "string" && uploadPath.test(m.path));
  if (!uploads.length) return { status: 200, body: { urls: {}, expiresIn: openSeconds } };
  const files = server.storage?.from(readingImageBucket);
  if (!files) return unavailable;
  const signed = await files.createSignedUrls(uploads.map(m => m.path as string), openSeconds);
  if (signed.error || !signed.data) return unavailable;
  const byPath = new Map(signed.data.filter(s => !s.error && s.signedUrl).map(s => [s.path, s.signedUrl]));
  const urls = Object.fromEntries(uploads.flatMap(m => { const url = byPath.get(m.path as string); return url ? [[m.id as string, url]] : []; }));
  return { status: 200, body: { urls, expiresIn: openSeconds } };
}
