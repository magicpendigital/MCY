import type { OwnerControlPlaneDependencies } from "./ownerControlPlane.ts";
import { inspectJpeg, readingImagePrivatePath, validReadingImageUpload } from "./readingImageContract.ts";

// Pictures inside a teacher's reading lesson (board BD-6). The teacher's browser uploads a small JPEG into the private bucket through a
// one-time signed URL this file asks for; size and type come from Storage and the pixel size from the file itself, never from the
// request. The author and the Owner open a picture through a 5-minute signed URL; nothing here publishes anything (the publisher copies
// a picture only for a version the Owner approved and switched on). Every call goes to a service-only RPC that re-checks the actor.
type Server = ReturnType<OwnerControlPlaneDependencies["clients"]>["server"];
type Result = { status: number; body: Record<string, unknown> };

const privateBucket = "teacher-private";
const publishedBucket = "reading-published";
const openSeconds = 300;
const allowedKeys: Record<string, string[]> = {
  reading_image_begin: ["action", "itemId", "size"],
  reading_image_finish: ["action", "imageId"],
  reading_images_read: ["action", "itemId"],
  reading_image_open: ["action", "imageId"],
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const itemId = /^[a-z0-9_-]{1,80}$/;
const publicFile = /^[0-9a-f]{64}\.jpg$/;
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

const named = new Set(["invalid_image", "image_not_found", "content_item_not_found", "upload_mismatch"]);
const forbidden = new Set(["active_teacher_required", "content_review_access_required"]);
function failure(error: { code?: string; message?: string } | null): Result {
  const code = error?.code, message = error?.message ?? "";
  if (code === "PT409") return { status: 409, body: { error: "image_conflict" } };
  if (code === "PT429") return { status: 429, body: { error: "image_limit_reached" } };
  if (code === "42501") return { status: 403, body: { error: forbidden.has(message) ? message : "content_access_required" } };
  if (code === "22023") return { status: message === "image_not_found" || message === "content_item_not_found" ? 404 : 400, body: { error: named.has(message) ? message : "invalid_image" } };
  return { status: 503, body: { error: "image_result_uncertain" } };
}
const unavailable: Result = { status: 503, body: { error: "image_storage_unavailable" } };

// Removes files, then takes them off the cleanup queue. Best effort: a path stays queued until Storage confirmed its removal.
async function removeFiles(server: Server, actor: string, bucket: string, queueBucket: string, paths: string[]): Promise<void> {
  if (!paths.length) return;
  const files = server.storage?.from(bucket);
  if (!files?.remove) return;
  try {
    const { error } = await files.remove(paths);
    if (error) return;
    await server.rpc("mcy_reading_image_cleanup_done", { p_actor_id: actor, p_bucket: queueBucket, p_paths: paths });
  } catch { /* stays queued */ }
}

/** Drops pictures nobody named for 24 hours and removes their files. The author's visit empties their own queue; the Owner's, everything. */
export async function sweepReadingImages(server: Server, actor: string): Promise<void> {
  try {
    const swept = await server.rpc("mcy_reading_images_sweep", { p_actor_id: actor });
    if (swept.error) return;
    const queued = await server.rpc("mcy_reading_image_cleanup_claim", { p_actor_id: actor });
    if (queued.error || !plain(queued.data) || !Array.isArray(queued.data.items)) return;
    const items = queued.data.items.filter(plain);
    await removeFiles(server, actor, privateBucket, "reading-images",
      items.filter(i => i.bucket === "reading-images" && typeof i.path === "string" && readingImagePrivatePath.test(i.path)).map(i => i.path as string));
    await removeFiles(server, actor, publishedBucket, "reading-published",
      items.filter(i => i.bucket === "reading-published" && typeof i.path === "string" && publicFile.test(i.path)).map(i => i.path as string));
  } catch { /* stays queued */ }
}

export async function handleReadingImages(payload: Record<string, unknown>, actor: string, server: Server): Promise<Result | null> {
  const action = payload.action;
  if (typeof action !== "string" || !(action in allowedKeys)) return null;
  if (Object.keys(payload).some(k => !allowedKeys[action].includes(k))) return { status: 400, body: { error: "invalid_request" } };
  const files = server.storage?.from(privateBucket);

  if (action === "reading_image_begin") {
    if (typeof payload.itemId !== "string" || !itemId.test(payload.itemId) || !validReadingImageUpload(payload.size)) return { status: 400, body: { error: "invalid_image" } };
    if (!files?.createSignedUploadUrl) return unavailable;
    const { data, error } = await server.rpc("mcy_reading_image_begin", { p_actor_id: actor, p_item_id: payload.itemId, p_size: payload.size });
    if (error || !plain(data)) return failure(error);
    const path = typeof data.path === "string" && readingImagePrivatePath.test(data.path) ? data.path : null;
    if (!path || typeof data.id !== "string" || !uuid.test(data.id) || !path.startsWith(`reading-images/${actor}/`)) return failure(null);
    const signed = await files.createSignedUploadUrl(path);
    if (signed.error || !signed.data?.token) return unavailable;
    return { status: 200, body: { id: data.id, path, token: signed.data.token, bucket: privateBucket } };
  }
  if (action === "reading_images_read") {
    if (typeof payload.itemId !== "string" || !itemId.test(payload.itemId)) return { status: 400, body: { error: "invalid_request" } };
    const { data, error } = await server.rpc("mcy_reading_images_read", { p_actor_id: actor, p_item_id: payload.itemId });
    if (error || !plain(data) || !Array.isArray(data.items)) return failure(error);
    await sweepReadingImages(server, actor);
    return { status: 200, body: { items: data.items } };
  }

  const id = payload.imageId;
  if (typeof id !== "string" || !uuid.test(id)) return { status: 400, body: { error: "invalid_request" } };

  if (action === "reading_image_finish") {
    if (!files?.list || !files.download) return unavailable;
    const folder = `reading-images/${actor}`;
    const listed = await files.list(folder, { limit: 2, search: id });
    if (listed.error) return unavailable;
    const file = listed.data?.find(x => x.name === id);
    if (!file) return { status: 400, body: { error: "upload_missing" } };
    const size = file.metadata?.size, mime = file.metadata?.mimetype;
    const drop = async () => { if (files.remove) await files.remove([`${folder}/${id}`]); };
    if (mime !== "image/jpeg" || !validReadingImageUpload(size)) { await drop(); return { status: 400, body: { error: "upload_mismatch" } }; }
    // The file itself is the only witness of its pixels and of what it still carries.
    const got = await files.download(`${folder}/${id}`);
    if (got.error || !got.data?.arrayBuffer) return unavailable;
    const bytes = new Uint8Array(await got.data.arrayBuffer());
    const facts = bytes.length === size ? inspectJpeg(bytes) : { ok: false as const, reason: "truncated" as const };
    if (!facts.ok) { await drop(); return { status: 400, body: { error: facts.reason === "has_metadata" ? "image_has_metadata" : "upload_mismatch" } }; }
    const { data, error } = await server.rpc("mcy_reading_image_finish", { p_actor_id: actor, p_id: id, p_size: size, p_mime: mime, p_width: facts.width, p_height: facts.height });
    if (error || !plain(data)) return failure(error);
    return { status: 200, body: { receipt: { id: data.id, status: data.status, width: data.width, height: data.height, unchanged: data.unchanged === true } } };
  }
  // reading_image_open
  if (!files) return unavailable;
  const { data, error } = await server.rpc("mcy_reading_image_open", { p_actor_id: actor, p_id: id });
  if (error || !plain(data)) return failure(error);
  const path = typeof data.path === "string" && readingImagePrivatePath.test(data.path) ? data.path : null;
  if (!path) return failure(null);
  const signed = await files.createSignedUrls([path], openSeconds);
  const url = signed.data?.[0]?.signedUrl;
  if (signed.error || !url || signed.data?.[0]?.error) return unavailable;
  return { status: 200, body: { url, expiresIn: openSeconds } };
}
