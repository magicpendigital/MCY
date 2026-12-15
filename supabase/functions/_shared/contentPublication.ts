import { internalWording } from "./readingPublication.ts";
import { validPayload, validAreas, validLabels, missingForChut, isScreenTextKey, validScreenValue } from "./contentWorkspaceContract.ts";
import { portraitPublicName } from "./teacherPortraitContract.ts";
import { certificateHttpsUrl, certificatePublicMax, certificatePublicName, publicMimeOfName } from "./teacherCertificateContract.ts";
import type { ContentManifest, PublishedCertificate, PublishedGroup, PublishedLabels, PublishedLesson, PublishedScreens, PublishedTeacher } from "./contentManifestTypes.ts";
export type { ContentManifest, PublishedCertificate, PublishedGroup, PublishedLesson, PublishedScreens, PublishedTeacher };

// The public snapshot of stored content that is effectively shown (phase 4). The database returns only versions that are approved
// at their exact version and switched on after the latest review; this module projects them into a whitelisted file the learner app
// reads without signing in. Author labels are decided here, at publish time. Nothing is read live by the app from private tables.
export const CONTENT_BUCKET = "content-published";
export const MANIFEST_PATH = "manifest.json";
export const EDITORS_CHOICE_LABEL = "Lựa chọn của biên tập · MCY biên soạn";
/** LC3d Q3 (Owner 12/12/2026, option a): the byline of an item a teacher handed to MCY, or of a deleted or ended teacher. */
export const MCY_TEACHER_LABEL = "Giảng viên MCY";

export type SnapshotItem = { item_id: string; kind: string; seq: number; content_hash: string; title: string; payload: Record<string, unknown>; author_kind: string; origin: string; author_label: string | null; author_ref?: string | null; byline_mcy_teacher?: boolean; chut_pool?: boolean };
export type SnapshotSource = { display: { discover_order: string[]; policies: { show_teacher_names: boolean; ai_image_label: boolean }; editors_choice: string[] }; display_version: number; items: SnapshotItem[]; teachers?: unknown[] };
const plain = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === "object" && !Array.isArray(v));
const clean = (...texts: unknown[]) => texts.every(t => typeof t === "string" && t.length > 0 && !internalWording.test(t));
const strings = (v: unknown): string[] => Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : [];

// The byline never names anyone who is not an active teacher at publish time, and never labels imported content.
// LC3d (migration 20261211190157, NOT APPLIED): byline_mcy_teacher === true (moved teacher -> MCY, or the teacher is deleted or ended)
// shows "Giảng viên MCY" while teacher names are shown, and nothing otherwise: never the old name, never "MCY biên soạn", never a page link.
// Absent (older database) keeps the earlier rule.
function byline(item: SnapshotItem, showTeacherNames: boolean): string | null {
  if (item.byline_mcy_teacher === true) return showTeacherNames ? MCY_TEACHER_LABEL : null;
  if (item.author_kind === "teacher") return showTeacherNames && typeof item.author_label === "string" && item.author_label.trim() ? item.author_label.trim().slice(0, 80) : null;
  return item.author_kind === "mcy" && item.origin === "authored" ? EDITORS_CHOICE_LABEL : null;
}

export const teacherRefPattern = /^t-[a-z0-9]{12}$/;
const youtubeIdPattern = /^[A-Za-z0-9_-]{11}$/;
const expertiseIds = ["hatha", "gentle", "yin", "desk", "breath", "short_meditation"];
const line = (v: unknown, max: number, required: boolean): v is string => typeof v === "string" && v.length <= max && (!required || v.trim().length > 0)
  && !/[<>]/.test(v) && (v === "" || !internalWording.test(v));
// Certificates the teacher chose to show (slice C, Owner 2/12): each entry is rebuilt key by key and checked on its own, so one bad
// entry is dropped without costing the page. `file` must be a random public name (never a private path) and `kind` must agree with it.
function publishedCertificates(raw: unknown, now: Date): PublishedCertificate[] {
  if (!Array.isArray(raw)) return [];
  const out: PublishedCertificate[] = [], seen = new Set<string>();
  for (const c of raw) {
    if (out.length >= certificatePublicMax) break;
    if (!plain(c) || typeof c.file !== "string" || !certificatePublicName.test(c.file) || seen.has(c.file)) continue;
    const verify = c.verify_url === undefined || c.verify_url === null ? null : c.verify_url;
    if (!line(c.title, 120, true) || !line(c.issuer, 120, true) || /[\u0001-\u001f\u007f]/.test(c.title + c.issuer) || c.title !== c.title.trim() || c.issuer !== c.issuer.trim()
      || !Number.isInteger(c.year) || (c.year as number) < 1950 || (c.year as number) > now.getUTCFullYear()
      || typeof c.month_seen !== "string" || !/^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(c.month_seen)
      || !(verify === null || (typeof verify === "string" && verify.length <= 300 && certificateHttpsUrl.test(verify)))
      || c.kind !== (publicMimeOfName(c.file) === "application/pdf" ? "pdf" : "image")) continue;
    seen.add(c.file);
    out.push({ title: c.title, issuer: c.issuer, year: c.year as number, month_seen: c.month_seen, ...(typeof verify === "string" ? { verify_url: verify } : {}), file: c.file, kind: c.kind });
  }
  return out;
}

// Teacher pages (wave B3): rebuilt key by key from what the database returned, so nothing outside this list can reach the file.
// A page that fails any check is left out, and so is every link to it.
function teacherPage(raw: unknown, now: Date): PublishedTeacher | null {
  if (!plain(raw)) return null;
  const r = raw;
  const years = r.years_teaching === null || r.years_teaching === undefined ? null : r.years_teaching;
  const languages = strings(r.languages).filter(l => l === "vi" || l === "en"), expertise = strings(r.expertise).filter(e => expertiseIds.includes(e));
  if (typeof r.ref !== "string" || !teacherRefPattern.test(r.ref) || !line(r.name, 80, true) || !line(r.tagline, 120, true) || !line(r.story ?? "", 1200, false)
    || !line(r.style ?? "", 500, false) || !line(r.suited_for ?? "", 500, false) || !line(r.cautions ?? "", 500, false)
    || !(years === null || (Number.isInteger(years) && (years as number) >= 0 && (years as number) <= 60))
    || !(r.intro_video_id === null || r.intro_video_id === undefined || (typeof r.intro_video_id === "string" && youtubeIdPattern.test(r.intro_video_id)))
    || typeof r.verified !== "boolean"
    || !(r.verified_month === null || r.verified_month === undefined || (typeof r.verified_month === "string" && /^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(r.verified_month)))
    || !(r.portrait === null || r.portrait === undefined || (typeof r.portrait === "string" && portraitPublicName.test(r.portrait)))) return null;
  const certificates = publishedCertificates(r.certificates, now);
  return {
    ref: r.ref, name: (r.name as string).trim(), tagline: r.tagline as string, story: (r.story ?? "") as string, style: (r.style ?? "") as string,
    suited_for: (r.suited_for ?? "") as string, cautions: (r.cautions ?? "") as string, years_teaching: years as number | null, languages, expertise,
    intro_video_id: typeof r.intro_video_id === "string" ? r.intro_video_id : null, verified: r.verified,
    verified_month: r.verified && typeof r.verified_month === "string" ? r.verified_month : null,
    portrait: typeof r.portrait === "string" ? r.portrait : null,
    ...(certificates.length ? { certificates } : {}),
  };
}

export function buildManifest(source: SnapshotSource, now = new Date()): ContentManifest {
  const show = source.display.policies.show_teacher_names;
  // Teacher pages exist only while teacher names are shown; a byline then links to its page when the page passed every check.
  // Owner rule 3/12: a teacher is shown on MCY only while at least one certificate is accepted (verified = accepted certificate and an
  // approved profile, decided in the database). A teacher without a verified page gets no byline and no page, so the name never reaches a learner.
  const pages = new Map<string, PublishedTeacher>();
  if (show && Array.isArray(source.teachers)) for (const raw of source.teachers) { const p = teacherPage(raw, now); if (p && p.verified && !pages.has(p.ref)) pages.set(p.ref, p); }
  const nameOf = (item: SnapshotItem): string | null => item.byline_mcy_teacher !== true && item.author_kind === "teacher" && !(typeof item.author_ref === "string" && pages.has(item.author_ref)) ? null : byline(item, show);
  const refOf = (item: SnapshotItem, label: string | null) => label && item.byline_mcy_teacher !== true && item.author_kind === "teacher" && typeof item.author_ref === "string" && pages.has(item.author_ref) ? { teacher_ref: item.author_ref } : {};
  const lessons: PublishedLesson[] = [];
  for (const item of source.items) {
    if (item.kind !== "video_lesson" || !validPayload("video_lesson", item.payload)) continue;
    const p = item.payload;
    if (!clean(item.title, p.summary)) continue;
    lessons.push({
      id: item.item_id, title: item.title, youtube_id: p.youtubeId as string, summary: p.summary as string, duration: p.durationLabel as string, orientation: p.orientation as "portrait" | "landscape",
      ...(typeof p.visibility === "string" ? { visibility: p.visibility } : {}), captions_verified: p.captionsVerified === true, caption_languages: strings(p.captionLanguages),
      ...(Array.isArray(p.tags) && p.tags.length ? { tags: strings(p.tags) } : {}), ...(validAreas(p.areas) ? { areas: p.areas } : {}),
      // CL4: labels leave the building only for a lesson the Owner switched on for Chút (the database says so in chut_pool, and only
      // while the global switch is on); a lesson whose labels are not complete or not well formed publishes none.
      ...(item.chut_pool === true && validLabels(p.labels) && missingForChut(p).length === 0 ? { labels: p.labels as PublishedLabels } : {}), byline: nameOf(item),
      ...refOf(item, nameOf(item)),
    });
  }
  const have = new Set(lessons.map(l => l.id));
  const groups: PublishedGroup[] = [];
  for (const item of source.items) {
    if (item.kind !== "course_group" || !validPayload("course_group", item.payload)) continue;
    const p = item.payload;
    const ids = strings(p.lessonIds).filter(id => have.has(id));
    const g = plain(p.guidance) ? p.guidance : null;
    const benefits = g ? strings(g.benefits) : [], cautions = g ? strings(g.cautions) : [];
    if (!ids.length || !clean(item.title, p.summary) || [...benefits, ...cautions].some(t => !clean(t))) continue;
    groups.push({ id: item.item_id, title: item.title, summary: p.summary as string, lesson_ids: ids, ...(g ? { guidance: { reviewed: g.reviewed === true, benefits, cautions } } : {}), byline: nameOf(item), ...refOf(item, nameOf(item)) });
  }
  // Screen texts: unlocked keys only, plain wording only; when two shown items set the same key the first in list order wins.
  const screens: PublishedScreens = {};
  for (const item of source.items) {
    if (item.kind !== "screen_text" || !validPayload("screen_text", item.payload)) continue;
    const locale = item.payload.locale as "vi-VN" | "en-US";
    for (const [key, value] of Object.entries(item.payload.entries as Record<string, unknown>)) {
      if (!isScreenTextKey(key) || !validScreenValue(value) || !clean(value)) continue;
      const bucket = (screens[locale] ??= {});
      if (!(key in bucket)) bucket[key] = value;
    }
  }
  const publishedLessons = lessons.filter(l => groups.some(g => g.lesson_ids.includes(l.id)));
  const known = new Set([...groups.map(g => g.id), ...publishedLessons.map(l => l.id)]);
  // Only the pages a published group or lesson links to.
  const linked = new Set([...groups, ...publishedLessons].map(x => x.teacher_ref).filter((r): r is string => typeof r === "string"));
  const teachers = [...pages.values()].filter(p => linked.has(p.ref));
  return {
    v: 1, generated_at: now.toISOString(),
    display: { discover_order: source.display.discover_order, policies: source.display.policies, editors_choice: source.display.editors_choice.filter(id => known.has(id)) },
    // Only groups that still hold a shown lesson, and only the lessons those groups use, are published.
    groups, lessons: publishedLessons,
    ...(Object.keys(screens).length ? { screens } : {}),
    ...(teachers.length ? { teachers } : {}),
  };
}

// Rebuilds the public file from a snapshot RPC (the Owner's mcy_content_snapshot, or a teacher's mcy_teacher_snapshot_refresh). The
// action that changed what is shown has already succeeded; undefined = no Storage in this runtime, false = the file was not rewritten.
// K1 (15/12/2026): the file is written from a snapshot read a moment earlier, so two overlapping publishes could leave the OLDER snapshot
// in the bucket (A reads, B reads and writes the newer one, A writes the older one over it). After every write the snapshot is read
// again; if it no longer matches what was written, the file is rewritten from the newer read (at most PUBLISH_ATTEMPTS writes). The last
// writer always verifies after its own write, so the file ends up equal to the database unless it keeps changing; then we say false.
export const PUBLISH_ATTEMPTS = 3;
type SnapshotServer = { rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>; storage?: unknown };
const isSource = (d: unknown): d is SnapshotSource => plain(d) && plain(d.display) && Array.isArray(d.items);
// The manifest without its timestamp: what the file says, independent of when it was built.
const content = (m: ContentManifest): string => JSON.stringify({ ...m, generated_at: "" });

// `first` is a snapshot the caller already read (and already mapped any error of); without it the first read happens here.
export async function publishSnapshotConverging(server: SnapshotServer, rpc: "mcy_content_snapshot" | "mcy_teacher_snapshot_refresh", actor: string, first?: SnapshotSource): Promise<SyncResult | undefined> {
  if (!server.storage) return undefined;
  try {
    let data: SnapshotSource;
    if (first) data = first;
    else {
      const read = await server.rpc(rpc, { p_actor_id: actor });
      if (read.error || !isSource(read.data)) return { ok: false, error: "write_failed" };
      data = read.data;
    }
    for (let attempt = 1; ; attempt++) {
      const written = await syncContentSnapshot(server.storage as ContentStorage, data);
      if (!written.ok) return written;
      const again = await server.rpc(rpc, { p_actor_id: actor });
      // The write succeeded; if the verifying read itself fails we cannot prove the file is current, so we do not claim it.
      if (again.error || !isSource(again.data)) return { ok: false, error: "write_failed" };
      if (content(buildManifest(again.data)) === content(buildManifest(data))) return written;
      if (attempt >= PUBLISH_ATTEMPTS) return { ok: false, error: "write_failed" };
      data = again.data;
    }
  } catch { return { ok: false, error: "write_failed" }; }
}

export async function republishSnapshot(server: SnapshotServer, rpc: "mcy_content_snapshot" | "mcy_teacher_snapshot_refresh", actor: string): Promise<boolean | undefined> {
  const result = await publishSnapshotConverging(server, rpc, actor);
  return result === undefined ? undefined : result.ok;
}

export type ContentStorage = {
  from(bucket: string): {
    upload?(path: string, body: string, options: { contentType: string; cacheControl: string; upsert: boolean }): PromiseLike<{ data: unknown; error: { message?: string } | null }>;
  };
};
export type SyncResult = { ok: true; groups: number; lessons: number } | { ok: false; error: "storage_unavailable" | "write_failed" | "too_large" };

export async function syncContentSnapshot(storage: ContentStorage | undefined, source: SnapshotSource): Promise<SyncResult> {
  const upload = storage?.from(CONTENT_BUCKET).upload;
  if (!storage || typeof upload !== "function") return { ok: false, error: "storage_unavailable" };
  const manifest = buildManifest(source);
  const body = JSON.stringify(manifest);
  if (body.length > 900_000) return { ok: false, error: "too_large" };
  try {
    // An empty manifest is still written: it withdraws everything and tells the app to use its bundled catalogue.
    const { error } = await storage.from(CONTENT_BUCKET).upload!(MANIFEST_PATH, body, { contentType: "application/json", cacheControl: "60", upsert: true });
    return error ? { ok: false, error: "write_failed" } : { ok: true, groups: manifest.groups.length, lessons: manifest.lessons.length };
  } catch {
    return { ok: false, error: "write_failed" };
  }
}
