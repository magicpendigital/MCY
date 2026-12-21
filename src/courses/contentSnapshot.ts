import { publicStorageBase } from "../backend/supabase";
import { portraitPublicName } from "../../supabase/functions/_shared/teacherPortraitContract";
import { certificateHttpsUrl, certificatePublicMax, certificatePublicName, publicMimeOfName } from "../../supabase/functions/_shared/teacherCertificateContract";
import type { ContentManifest, PublishedCertificate, PublishedGroup, PublishedLesson, PublishedTeacher } from "../../supabase/functions/_shared/contentManifestTypes";
import type { CourseLesson, FreeCourse } from "./freeCourses";
import { LESSON_AREAS } from "./lessonFinder";
import { setScreenOverrides } from "../i18n";
import { dropInvalidLabels } from "./lessonLabelsParse.ts";
import { isScreenTextKey, validScreenValue } from "../../supabase/functions/_shared/contentWorkspaceContract";

// The learner catalogue. When the Owner has approved and switched on content, the server writes one public snapshot file and
// this app reads it (no sign-in). Anything wrong with that file, or no file, means the bundled catalogue is used, so a failure
// here can never leave the Khám phá screen empty. Every value is checked before it is used.
export type SectionId = "editors_choice" | "video_groups" | "quick_find" | "reading";
export type EditorsPick = { courseId: string; lessonId: string | null; title: string; subtitle: string; byline: string | null };
export type Catalog = {
  courses: FreeCourse[];
  source: "snapshot" | "bundled";
  display: { order: SectionId[]; picks: EditorsPick[]; showTeacherNames: boolean; aiImageLabel: boolean };
  /** Wave B3: teacher pages, empty unless the snapshot shows teacher names. */
  teachers: PublishedTeacher[];
};

const BUCKET = "content-published";
const sections: readonly SectionId[] = ["editors_choice", "video_groups", "quick_find", "reading"];
// Today's screen: the finder first, the video groups, reading last. Used until a snapshot says otherwise.
const noTeachers: PublishedTeacher[] = [];
const bundledDisplay: Catalog["display"] = { order: ["quick_find", "video_groups", "reading"], picks: [], showTeacherNames: true, aiImageLabel: true };
const itemId = /^[a-z0-9_-]{1,80}$/;
const areaIds: readonly string[] = LESSON_AREAS.map(a => a.id);
const youtubeId = /^[A-Za-z0-9_-]{11}$/;
const plain = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === "object" && !Array.isArray(v));
const text = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;
const textList = (v: unknown, max: number, each: number): v is string[] => Array.isArray(v) && v.length <= max && v.every(s => text(s, each));

function parseLesson(raw: unknown): PublishedLesson | null {
  if (!plain(raw) || !text(raw.id, 80) || !itemId.test(raw.id) || !text(raw.title, 200) || typeof raw.youtube_id !== "string" || !youtubeId.test(raw.youtube_id)
    || !text(raw.summary, 1000) || typeof raw.duration !== "string" || !/^[0-9]{1,2}:[0-9]{2}$/.test(raw.duration) || (raw.orientation !== "portrait" && raw.orientation !== "landscape")
    || typeof raw.captions_verified !== "boolean" || !textList(raw.caption_languages, 6, 12) || !(raw.byline === null || text(raw.byline, 120))
    || !(raw.visibility === undefined || ["private", "unlisted", "public"].includes(raw.visibility as string)) || !(raw.tags === undefined || textList(raw.tags, 8, 40))
    || !(raw.areas === undefined || (Array.isArray(raw.areas) && raw.areas.length <= 5 && new Set(raw.areas).size === raw.areas.length && raw.areas.every(a => typeof a === "string" && areaIds.includes(a))))) return null;
  return dropInvalidLabels(raw) as unknown as PublishedLesson;
}
// Teacher pages (wave B3) are tolerant like screen texts: a page that fails a check is dropped on its own, and every link to it with it,
// so the course still opens and shows the plain name.
const teacherRef = /^t-[a-z0-9]{12}$/;
const expertiseIds = ["hatha", "gentle", "yin", "desk", "breath", "short_meditation"];
const optional = (v: unknown, max: number) => v === "" || text(v, max);
function parseTeacher(raw: unknown): PublishedTeacher | null {
  if (!plain(raw) || typeof raw.ref !== "string" || !teacherRef.test(raw.ref) || !text(raw.name, 80) || !text(raw.tagline, 120) || !optional(raw.story, 1200)
    || !optional(raw.style, 500) || !optional(raw.suited_for, 500) || !optional(raw.cautions, 500)
    || !(raw.years_teaching === null || (Number.isInteger(raw.years_teaching) && (raw.years_teaching as number) >= 0 && (raw.years_teaching as number) <= 60))
    || !Array.isArray(raw.languages) || !Array.isArray(raw.expertise) || typeof raw.verified !== "boolean"
    || !(raw.intro_video_id === null || (typeof raw.intro_video_id === "string" && youtubeId.test(raw.intro_video_id)))
    || !(raw.verified_month === null || (typeof raw.verified_month === "string" && /^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(raw.verified_month)))) return null;
  // Wave B4: a portrait that is absent (older file) or not a plain random name shows the initial instead; the page itself stays.
  const certificates = parseCertificates(raw.certificates);
  return {
    ref: raw.ref, name: raw.name, tagline: raw.tagline, story: raw.story as string, style: raw.style as string, suited_for: raw.suited_for as string, cautions: raw.cautions as string,
    years_teaching: raw.years_teaching as number | null, languages: raw.languages.filter(l => l === "vi" || l === "en"),
    expertise: raw.expertise.filter((e): e is string => typeof e === "string" && expertiseIds.includes(e)), intro_video_id: raw.intro_video_id as string | null,
    verified: raw.verified, verified_month: raw.verified ? raw.verified_month as string | null : null,
    portrait: typeof raw.portrait === "string" && portraitPublicName.test(raw.portrait) ? raw.portrait : null,
    ...(certificates.length ? { certificates } : {}),
  };
}
// Slice C3: certificates the teacher chose to show. Tolerant like the portrait: an entry that fails any check is dropped on its own (an older
// or newer file can never break the page), at most 5 are kept, the text is plain (no angle brackets or control characters) and links are https.
const certLine = (v: unknown): v is string => typeof v === "string" && v.length >= 1 && v.length <= 120 && v === v.trim() && !/[<>\u0000-\u001f\u007f]/.test(v);
function parseCertificate(raw: unknown): PublishedCertificate | null {
  if (!plain(raw) || typeof raw.file !== "string" || !certificatePublicName.test(raw.file) || !certLine(raw.title) || !certLine(raw.issuer)
    || !Number.isInteger(raw.year) || (raw.year as number) < 1950 || (raw.year as number) > 2200
    || typeof raw.month_seen !== "string" || !/^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(raw.month_seen)
    || !(raw.verify_url === undefined || (typeof raw.verify_url === "string" && raw.verify_url.length <= 300 && certificateHttpsUrl.test(raw.verify_url)))
    || raw.kind !== (publicMimeOfName(raw.file) === "application/pdf" ? "pdf" : "image")) return null;
  return { title: raw.title, issuer: raw.issuer, year: raw.year as number, month_seen: raw.month_seen, ...(typeof raw.verify_url === "string" ? { verify_url: raw.verify_url } : {}), file: raw.file, kind: raw.kind as "image" | "pdf" };
}
function parseCertificates(raw: unknown): PublishedCertificate[] {
  if (!Array.isArray(raw)) return [];
  const out: PublishedCertificate[] = [];
  for (const item of raw) { if (out.length >= certificatePublicMax) break; const c = parseCertificate(item); if (c && !out.some(o => o.file === c.file)) out.push(c); }
  return out;
}
function parseTeachers(raw: unknown): PublishedTeacher[] {
  if (!Array.isArray(raw)) return [];
  const out = new Map<string, PublishedTeacher>();
  for (const item of raw.slice(0, 50)) { const t = parseTeacher(item); if (t && !out.has(t.ref)) out.set(t.ref, t); }
  return [...out.values()];
}
// A link to a page that is not in the file is removed; the byline itself stays.
function withoutDeadRef<T extends { teacher_ref?: string }>(item: T, refs: Set<string>): T {
  if (item.teacher_ref === undefined || refs.has(item.teacher_ref)) return item;
  const copy = { ...item };
  delete copy.teacher_ref;
  return copy;
}
function parseGroup(raw: unknown): PublishedGroup | null {
  if (!plain(raw) || !text(raw.id, 80) || !itemId.test(raw.id) || !text(raw.title, 200) || !text(raw.summary, 1000) || !textList(raw.lesson_ids, 80, 80) || raw.lesson_ids.length === 0
    || !(raw.byline === null || text(raw.byline, 120))) return null;
  if (raw.guidance !== undefined && !(plain(raw.guidance) && typeof raw.guidance.reviewed === "boolean" && textList(raw.guidance.benefits, 8, 300) && textList(raw.guidance.cautions, 8, 300))) return null;
  return raw as unknown as PublishedGroup;
}
// Screen texts are cosmetic and the allow-list can grow on the server before an old app knows the key, so this is tolerant: unknown keys,
// unknown locales and bad values are dropped one by one and never invalidate the catalogue.
function parseScreens(raw: unknown): ContentManifest["screens"] {
  if (!plain(raw)) return undefined;
  const out: NonNullable<ContentManifest["screens"]> = {};
  for (const locale of ["vi-VN", "en-US"] as const) {
    const entries = raw[locale];
    if (!plain(entries)) continue;
    const kept: Record<string, string> = {};
    for (const [key, value] of Object.entries(entries)) if (isScreenTextKey(key) && validScreenValue(value)) kept[key] = value;
    if (Object.keys(kept).length) out[locale] = kept;
  }
  return Object.keys(out).length ? out : undefined;
}
export function parseManifest(data: unknown): ContentManifest | null {
  if (!plain(data) || data.v !== 1 || !Array.isArray(data.groups) || !Array.isArray(data.lessons) || data.groups.length > 20 || data.lessons.length > 300 || !plain(data.display)) return null;
  const d = data.display;
  if (!Array.isArray(d.discover_order) || d.discover_order.length !== 4 || new Set(d.discover_order).size !== 4 || !d.discover_order.every(s => sections.includes(s as SectionId))
    || !plain(d.policies) || typeof d.policies.show_teacher_names !== "boolean" || typeof d.policies.ai_image_label !== "boolean" || !textList(d.editors_choice, 3, 80)) return null;
  const order = d.discover_order as string[];
  if (order.indexOf("video_groups") > order.indexOf("reading")) return null;
  const lessons = data.lessons.map(parseLesson), groups = data.groups.map(parseGroup);
  if (lessons.some(l => l === null) || groups.some(g => g === null)) return null;
  const known = new Set((lessons as PublishedLesson[]).map(l => l.id));
  // Every group must only use lessons that are in the file, and ids must be unique.
  if ((groups as PublishedGroup[]).some(g => g.lesson_ids.some(id => !known.has(id))) || known.size !== lessons.length || new Set((groups as PublishedGroup[]).map(g => g.id)).size !== groups.length) return null;
  const teachers = d.policies.show_teacher_names ? parseTeachers(data.teachers) : [];
  const refs = new Set(teachers.map(t => t.ref));
  return { v: 1, generated_at: typeof data.generated_at === "string" ? data.generated_at : "", display: d as ContentManifest["display"],
    groups: (groups as PublishedGroup[]).map(g => withoutDeadRef(g, refs)), lessons: (lessons as PublishedLesson[]).map(l => withoutDeadRef(l, refs)),
    ...(parseScreens(data.screens) ? { screens: parseScreens(data.screens) } : {}), ...(teachers.length ? { teachers } : {}) };
}

// Ids of the imported catalogue stay what the device already remembers: group-gentle -> gentle, video-gentle-01 -> 01.
const courseIdOf = (groupId: string) => groupId.startsWith("group-") ? groupId.slice(6) : groupId;
const lessonIdOf = (courseId: string, id: string) => id.startsWith(`video-${courseId}-`) && id.length > `video-${courseId}-`.length ? id.slice(`video-${courseId}-`.length) : id;

export function catalogFromManifest(m: ContentManifest): Catalog {
  const byId = new Map(m.lessons.map(l => [l.id, l]));
  const show = m.display.policies.show_teacher_names;
  const courses: FreeCourse[] = m.groups.map(g => {
    const courseId = courseIdOf(g.id);
    const lessons: CourseLesson[] = g.lesson_ids.map(id => byId.get(id)!).map(l => ({
      id: lessonIdOf(courseId, l.id), youtubeId: l.youtube_id, title: l.title, duration: l.duration, description: l.summary, visibility: l.visibility === "private" || l.visibility === "public" ? l.visibility : "unlisted",
      orientation: l.orientation, channelCaptionsVerified: l.captions_verified, channelCaptionLanguages: l.caption_languages, ...(l.areas ? { areas: l.areas } : {}), ...(l.labels ? { labels: l.labels } : {}), byline: show ? l.byline : null,
      ...(show && l.byline && l.teacher_ref ? { teacherRef: l.teacher_ref } : {}),
    }));
    return { id: courseId, title: g.title, description: g.summary, ...(g.guidance ? { guidance: g.guidance } : {}), lessons, ...(show && g.byline && g.teacher_ref ? { teacherRef: g.teacher_ref } : {}) };
  });
  const picks: EditorsPick[] = [];
  for (const id of m.display.editors_choice) {
    const group = m.groups.find(g => g.id === id);
    if (group) { const c = courses.find(x => x.id === courseIdOf(group.id)); if (c) picks.push({ courseId: c.id, lessonId: c.lessons[0]?.id ?? null, title: c.title, subtitle: c.description, byline: show ? group.byline : null }); continue; }
    const lesson = byId.get(id);
    const owner = lesson && m.groups.find(g => g.lesson_ids.includes(id));
    const c = owner && courses.find(x => x.id === courseIdOf(owner.id));
    if (lesson && c) picks.push({ courseId: c.id, lessonId: lessonIdOf(c.id, lesson.id), title: lesson.title, subtitle: c.title, byline: show ? lesson.byline : null });
  }
  return { courses, source: "snapshot", display: { order: m.display.discover_order as SectionId[], picks, showTeacherNames: show, aiImageLabel: m.display.policies.ai_image_label }, teachers: show ? m.teachers ?? noTeachers : noTeachers };
}

async function fetchManifest(): Promise<ContentManifest | null> {
  const root = publicStorageBase(BUCKET);
  if (!root) return null;
  try {
    const response = await fetch(`${root}/manifest.json`, { cache: "no-cache", credentials: "omit", headers: { Accept: "application/json" } });
    if (!response.ok) return null;
    return parseManifest(await response.json());
  } catch {
    return null;
  }
}

// One read per app session. The bundled catalogue is the answer whenever the snapshot is missing, empty or invalid.
let catalogRead: Promise<Catalog> | null = null;
export function loadCatalog(refresh = false): Promise<Catalog> {
  if (catalogRead && !refresh) return catalogRead;
  const request = (async (): Promise<Catalog> => {
    const [bundled, manifest] = await Promise.all([import("./freeCourses"), fetchManifest()]);
    // Screen texts come from the same file and follow the same fallback: no usable snapshot means every text is the app's own.
    if (manifest && manifest.groups.length > 0) { setScreenOverrides(manifest.screens ?? {}); return catalogFromManifest(manifest); }
    setScreenOverrides({});
    // PL-05 (OD-08): the fallback holds only the 15 minimum clips, never the whole bundled source.
    return { courses: (await import("./bundledApproved")).approvedBundle(bundled.FREE_COURSES), source: "bundled", display: bundledDisplay, teachers: noTeachers };
  })();
  catalogRead = request;
  // A failed bundled import must not be cached: the next visit can retry.
  request.catch(() => { if (catalogRead === request) catalogRead = null; });
  return request;
}
