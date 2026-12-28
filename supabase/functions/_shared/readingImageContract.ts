// Pictures inside a teacher's reading lesson (plan plans/active/2026-12-26-bai-doc-moi-giang-vien.md, board BD-6): the rules shared by
// the Edge handler, the publisher and the staff editor. The database repeats the size and pixel limits.
//  * The browser shrinks the picture to a small JPEG (long edge 1600 px, under 400 KB) and drops its hidden metadata; the server
//    does not believe that: it downloads the uploaded file, reads its real pixel size and refuses any file that still carries EXIF/XMP
//    (APP1), IPTC/Photoshop (APP13) or a comment segment.
//  * A lesson version names a picture by the database row id (`imageId`); the version's media entry is built by the server from the
//    database facts, never from the request.

export const readingImageKinds = ["photo", "drawing", "ai"] as const;
export type ReadingImageKind = typeof readingImageKinds[number];
export const readingImageLimits = { perStep: 4, perLesson: 12, maxBytes: 409600, maxSide: 4000, altMin: 10, altMax: 600, captionMax: 400 } as const;
/** The media entry id of a teacher's picture inside a version; library media never starts with it. */
export const readingImageEntryPrefix = "img-";
export const readingImagePrivatePath = /^reading-images\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const stepId = /^[a-z0-9_-]{1,40}$/;
const publicName = /^[0-9a-f]{64}$/;

const plain = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === "object" && !Array.isArray(v));

export const validReadingImageUpload = (size: unknown) => typeof size === "number" && Number.isInteger(size) && size >= 1 && size <= readingImageLimits.maxBytes;

export type JpegFacts = { ok: true; width: number; height: number } | { ok: false; reason: "not_jpeg" | "has_metadata" | "truncated" | "bad_size" };

/** Reads the real size of a baseline or progressive JPEG and refuses a file that carries hidden metadata. */
export function inspectJpeg(bytes: Uint8Array): JpegFacts {
  const n = bytes.length;
  if (n < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return { ok: false, reason: "not_jpeg" };
  if (bytes[n - 2] !== 0xff || bytes[n - 1] !== 0xd9) return { ok: false, reason: "truncated" };
  let i = 2, width = 0, height = 0;
  while (i + 1 < n) {
    if (bytes[i] !== 0xff) return { ok: false, reason: "not_jpeg" };
    let marker = bytes[i + 1];
    while (marker === 0xff && i + 2 < n) { i++; marker = bytes[i + 1]; } // fill bytes
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x00) { i += 2; continue; }
    if (marker === 0xd9) break;
    if (i + 3 >= n) return { ok: false, reason: "truncated" };
    const length = (bytes[i + 2] << 8) | bytes[i + 3];
    if (length < 2 || i + 2 + length > n) return { ok: false, reason: "truncated" };
    if (marker === 0xe1 || marker === 0xed || marker === 0xfe) return { ok: false, reason: "has_metadata" };
    const frame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (frame) {
      if (length < 8) return { ok: false, reason: "truncated" };
      height = (bytes[i + 5] << 8) | bytes[i + 6];
      width = (bytes[i + 7] << 8) | bytes[i + 8];
    }
    if (marker === 0xda) {
      if (!width || !height) return { ok: false, reason: "bad_size" };
      return width <= readingImageLimits.maxSide && height <= readingImageLimits.maxSide ? { ok: true, width, height } : { ok: false, reason: "bad_size" };
    }
    i += 2 + length;
  }
  return { ok: false, reason: "truncated" };
}

export type ReadingImageInput = { imageId: string; stepId: string; alt: string; caption?: string; kind: ReadingImageKind; rights: true };

const noMarkup = (t: string) => !/[<>]/.test(t) && !/(https?:|www\.)/i.test(t);
/** What a save may say about pictures: the full list wanted in the new version (an empty list removes them all). */
export function validReadingImages(value: unknown): value is ReadingImageInput[] {
  if (!Array.isArray(value) || value.length > readingImageLimits.perLesson) return false;
  const ids = new Set<string>();
  const perStep = new Map<string, number>();
  for (const item of value) {
    if (!plain(item) || Object.keys(item).some(k => !["imageId", "stepId", "alt", "caption", "kind", "rights"].includes(k))) return false;
    if (typeof item.imageId !== "string" || !uuid.test(item.imageId) || ids.has(item.imageId)) return false;
    ids.add(item.imageId);
    if (typeof item.stepId !== "string" || !stepId.test(item.stepId)) return false;
    if (typeof item.alt !== "string" || item.alt.trim().length < readingImageLimits.altMin || item.alt.length > readingImageLimits.altMax || !noMarkup(item.alt)) return false;
    if (item.caption !== undefined && item.caption !== "" && (typeof item.caption !== "string" || item.caption.trim().length < 1 || item.caption.length > readingImageLimits.captionMax || !noMarkup(item.caption))) return false;
    if (!(readingImageKinds as readonly unknown[]).includes(item.kind) || item.rights !== true) return false;
    const count = (perStep.get(item.stepId) ?? 0) + 1;
    if (count > readingImageLimits.perStep) return false;
    perStep.set(item.stepId, count);
  }
  return true;
}

export type ResolvedImage = { id: string; path: string; public_name: string; width: number; height: number };
export const resolvedImages = (data: unknown): ResolvedImage[] | null => {
  if (!plain(data) || !Array.isArray(data.items)) return null;
  const out: ResolvedImage[] = [];
  for (const row of data.items) {
    if (!plain(row) || typeof row.id !== "string" || !uuid.test(row.id) || typeof row.path !== "string" || !readingImagePrivatePath.test(row.path)
      || typeof row.public_name !== "string" || !publicName.test(row.public_name) || !Number.isInteger(row.width) || !Number.isInteger(row.height)) return null;
    out.push({ id: row.id, path: row.path, public_name: row.public_name, width: Number(row.width), height: Number(row.height) });
  }
  return out;
};

/** A media entry that belongs to a teacher's picture (built by the server; a request can never carry one). */
export const isTeacherImageEntry = (m: unknown): boolean => plain(m) && ("imageId" in m || (typeof m.id === "string" && m.id.startsWith(readingImageEntryPrefix)));

/** The payload without any teacher picture: the library media list and each step's own media ids, as the edit lock compares them. */
export function withoutTeacherImages(payload: Record<string, unknown>): Record<string, unknown> {
  const media = Array.isArray(payload.media) ? payload.media.filter(m => !isTeacherImageEntry(m)) : payload.media;
  const steps = Array.isArray(payload.steps) ? payload.steps.map(s => {
    if (!plain(s) || !Array.isArray(s.mediaIds)) return s;
    const ids = s.mediaIds.filter(id => !(typeof id === "string" && id.startsWith(readingImageEntryPrefix)));
    const { mediaIds: _gone, ...rest } = s;
    return ids.length || s.mediaIds.length === 0 ? { ...rest, mediaIds: ids } : rest;
  }) : payload.steps;
  return { ...payload, media, steps };
}

/** The teacher pictures of a stored version, as they were saved. */
export const teacherImageEntries = (payload: Record<string, unknown>): Record<string, unknown>[] =>
  (Array.isArray(payload.media) ? payload.media : []).filter((m): m is Record<string, unknown> => plain(m) && isTeacherImageEntry(m));

export function imageEntry(input: ReadingImageInput, file: ResolvedImage): Record<string, unknown> {
  const caption = typeof input.caption === "string" ? input.caption.trim() : "";
  return {
    id: `${readingImageEntryPrefix}${file.id}`, imageId: file.id, stepId: input.stepId, status: "draft_present", path: file.path, sha256: file.public_name,
    mime: "image/jpeg", width: file.width, height: file.height, alt: input.alt.trim(), ...(caption ? { caption } : {}),
    kind: input.kind, synthetic: input.kind === "ai", rights: "teacher_confirmed",
  };
}

/** The picture entries of a version into the payload: media list and each step's media ids. The library media stays as it was. */
export function withImages(payload: Record<string, unknown>, entries: Record<string, unknown>[]): Record<string, unknown> {
  const base = withoutTeacherImages(payload);
  const library = Array.isArray(base.media) ? base.media : [];
  const steps = (Array.isArray(base.steps) ? base.steps : []).map(s => {
    if (!plain(s)) return s;
    const mine = entries.filter(e => e.stepId === s.id).map(e => String(e.id));
    if (!mine.length) return s;
    return { ...s, mediaIds: [...(Array.isArray(s.mediaIds) ? s.mediaIds : []), ...mine] };
  });
  return { ...base, media: [...library, ...entries], steps };
}
