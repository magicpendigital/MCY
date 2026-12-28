// Strict payload shapes for content saved through the workspace. The database stores any jsonb object of the right size;
// this contract is what makes a saved version well-formed. Reading units come from the import or from a teacher's new lesson (BD-5).
export const contentKinds = ["video_lesson", "course_group", "reading_unit", "screen_text"] as const;
export type ContentKind = typeof contentKinds[number];
// Kinds a person can write through save_content; a teacher may write video lessons and courses, and new versions of a reading unit they own (the database enforces this too).
export const authorableKinds: readonly ContentKind[] = ["video_lesson", "course_group", "reading_unit", "screen_text"];

// Screen texts an author may replace through the content workspace (also read by the learner app and the Edge publisher, which is why
// it lives in this import-free file). Everything NOT listed is locked ("đã chốt"): Owner-approved copy, consent and privacy notes,
// safety and body-check wording stay in the app code and change only with the Owner's sign-off and a release. Add a key only when the
// Owner agrees the text may change without a release; it must exist in the app texts (src/i18n/*.ts, joined in src/i18n.ts; a test checks), carry no {placeholder}, and not be
// a privacy, consent, safety or medical statement.
export const screenTextKeys = [
  "discover.freeCourses",
  "discover.freeCoursesLead",
  "discover.courseStatus",
  "course.lessonsHeading",
] as const;
export type ScreenTextKey = typeof screenTextKeys[number];
export const isScreenTextKey = (key: string): key is ScreenTextKey => (screenTextKeys as readonly string[]).includes(key);
// A replacement is plain text only: no placeholder braces (the app code decides where values go) and a bounded length.
export const validScreenValue = (v: unknown): v is string => typeof v === "string" && v.trim().length >= 1 && v.length <= 500 && !/[{}<>]/.test(v);

const plain = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === "object" && !Array.isArray(v));
const onlyKeys = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).every(k => keys.includes(k));
const str = (v: unknown, min: number, max: number) => typeof v === "string" && v.trim().length >= min && v.length <= max;
const strings = (v: unknown, maxCount: number, maxLen: number, pattern?: RegExp): v is string[] =>
  Array.isArray(v) && v.length <= maxCount && v.every(s => typeof s === "string" && s.trim().length > 0 && s.length <= maxLen && (!pattern || pattern.test(s)));

const youtubeId = /^[A-Za-z0-9_-]{11}$/;
const durationLabel = /^\d{1,2}:\d{2}$/;
const lessonId = /^video-[a-z0-9_-]{1,74}$/;
const languageTag = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/;
// Browse areas a lesson can be filed under, chosen by the author (replaces guessing from the title). Must match LessonArea in src/courses/lessonFinder.ts.
export const lessonAreaIds = ["neck-shoulders", "back", "hips-legs", "whole-body", "poses"] as const;
export const validAreas = (v: unknown): v is string[] => Array.isArray(v) && v.length <= lessonAreaIds.length && new Set(v).size === v.length && v.every(a => (lessonAreaIds as readonly string[]).includes(a as string));

// CL3 (Owner 13/12): labels the teacher declares so Chút (rule-based now, AI later) can choose lessons. Same words as the Owner's layer-2
// catalogue (supabase/functions/_shared/layer2Catalog.ts: pace, guidance, floorContact, energy, intents) plus a few situation labels.
// A lesson is "complete" for Chút when it has areas, pace, floorContact and guidance; the rest only sharpen the choice. Every value is
// a closed word: no free text, no age or health label. A draft may carry any part of it; only the shape is checked here.
export const labelPaces = ["slow", "steady"] as const;
export const labelGuidance = ["more", "less"] as const;
export const labelEnergies = ["Rất thấp", "Thấp", "Bình thường", "Khá ổn", "Tràn đầy"] as const;
export const labelIntents = ["Thả lỏng", "Bắt nhịp", "Tập trung"] as const;
export const labelContexts = ["ngoi_nhieu", "nguoi_moi", "tap_tren_ghe", "nhe_khop", "truoc_ngu"] as const;
export const maxLabelContexts = 3;
const closedSubset = (v: unknown, allowed: readonly string[], max: number) => Array.isArray(v) && v.length <= max && new Set(v).size === v.length && v.every(x => typeof x === "string" && allowed.includes(x));
export const validLabels = (v: unknown): boolean => {
  if (!plain(v) || !onlyKeys(v, ["pace", "floorContact", "guidance", "intents", "energy", "contexts"])) return false;
  return (v.pace === undefined || (labelPaces as readonly unknown[]).includes(v.pace))
    && (v.floorContact === undefined || typeof v.floorContact === "boolean")
    && (v.guidance === undefined || (labelGuidance as readonly unknown[]).includes(v.guidance))
    && (v.intents === undefined || closedSubset(v.intents, labelIntents, labelIntents.length))
    && (v.energy === undefined || closedSubset(v.energy, labelEnergies, labelEnergies.length))
    && (v.contexts === undefined || closedSubset(v.contexts, labelContexts, maxLabelContexts));
};
// What a lesson still lacks before Chút may use it. Reads only the payload, so the client, the Owner screens and a later publisher agree.
export const missingForChut = (payload: unknown): ("areas" | "pace" | "floorContact" | "guidance")[] => {
  const p = plain(payload) ? payload : {};
  const l = plain(p.labels) ? p.labels : {};
  const missing: ("areas" | "pace" | "floorContact" | "guidance")[] = [];
  if (!Array.isArray(p.areas) || p.areas.length === 0) missing.push("areas");
  if (l.pace !== "slow" && l.pace !== "steady") missing.push("pace");
  if (typeof l.floorContact !== "boolean") missing.push("floorContact");
  if (l.guidance !== "more" && l.guidance !== "less") missing.push("guidance");
  return missing;
};

export function validPayload(kind: string, payload: unknown): boolean {
  if (!plain(payload)) return false;
  if (kind === "video_lesson") {
    return onlyKeys(payload, ["youtubeId", "summary", "durationLabel", "orientation", "visibility", "captionsVerified", "captionLanguages", "tags", "areas", "labels"])
      && typeof payload.youtubeId === "string" && youtubeId.test(payload.youtubeId)
      && str(payload.summary, 1, 1000)
      && typeof payload.durationLabel === "string" && durationLabel.test(payload.durationLabel)
      && (payload.orientation === "portrait" || payload.orientation === "landscape")
      && (payload.visibility === undefined || ["private", "unlisted", "public"].includes(payload.visibility as string))
      && (payload.captionsVerified === undefined || typeof payload.captionsVerified === "boolean")
      && (payload.captionLanguages === undefined || strings(payload.captionLanguages, 6, 12, languageTag))
      && (payload.tags === undefined || strings(payload.tags, 8, 40))
      && (payload.areas === undefined || validAreas(payload.areas))
      && (payload.labels === undefined || validLabels(payload.labels));
  }
  if (kind === "course_group") {
    const g = payload.guidance;
    return onlyKeys(payload, ["summary", "lessonIds", "guidance"])
      && str(payload.summary, 1, 1000)
      && strings(payload.lessonIds, 80, 80, lessonId) && new Set(payload.lessonIds as string[]).size === (payload.lessonIds as string[]).length
      && (g === undefined || (plain(g) && onlyKeys(g, ["reviewed", "benefits", "cautions"]) && typeof g.reviewed === "boolean"
        && strings(g.benefits, 8, 300) && strings(g.cautions, 8, 300)));
  }
  if (kind === "reading_unit") return validReadingUnit(payload);
  if (kind === "screen_text") {
    if (!onlyKeys(payload, ["locale", "entries"]) || (payload.locale !== "vi-VN" && payload.locale !== "en-US") || !plain(payload.entries)) return false;
    // Only keys on the allow-list can be replaced; every other key is locked ("đã chốt") and is refused, not ignored.
    const keys = Object.keys(payload.entries);
    return keys.length >= 1 && keys.every(k => isScreenTextKey(k) && validScreenValue((payload.entries as Record<string, unknown>)[k]));
  }
  return false;
}

// Reading unit (E2, Owner 30/11): the teacher edits the text and the order or blocks (steps) of a unit they own. The shape below is the
// registry's `ReadingUnitContent`. Text a learner reads carries no markup and no web address. Images from the reviewed library are not
// editable: the media list and each existing step's media stay as the previous version had them. A lesson a teacher wrote may carry the
// teacher's own uploaded images (board BD-6), which a new version may change (`readingEditProblem`).
const readingKeys = ["unitId", "revision", "locale", "title", "intro", "audience", "prerequisites", "preparation", "stopGuidance", "learningObjectives", "readTimeNote", "productionStatus", "blockers", "steps", "media"];
const stepKeys = ["id", "order", "title", "body", "detail", "entry", "exit", "alternative", "stopCue", "mediaIds"];
const stepId = /^[a-z0-9_-]{1,40}$/;
export const readingLimits = { steps: 40, title: 200, body: 2000, other: 1500, listItems: 12, listItemLength: 500 } as const;
/** Text a learner reads carries no markup and no web address. The editor uses it to name the field that breaks the rule. */
export const hasLinkOrTag = (text: string): boolean => /[<>]/.test(text) || /(https?:|www\.)/i.test(text);
const safeText = (v: unknown, min: number, max: number) => str(v, min, max) && !hasLinkOrTag(v as string);
// An optional text may be absent or an empty string (the registry writes "" for a step without an entry/exit pose).
const optText = (v: unknown, max: number) => v === undefined || v === "" || safeText(v, 1, max);
const textOrList = (v: unknown) => v === undefined || v === "" || safeText(v, 1, readingLimits.other) || (Array.isArray(v) && v.length <= readingLimits.listItems && v.every(t => safeText(t, 1, readingLimits.listItemLength)));

// Images a teacher uploaded (media entries with source "upload"). The database checks that each one is a file the author uploaded;
// this checks the shape, the limits and that every image belongs to exactly one step.
export const uploadLimits = { perStep: 4, perLesson: 12, alt: 600, caption: 400, minAlt: 10 } as const;
export const maxUploadBytes = 409600;
export const maxUploadEdge = 4000;
export const uploadKinds = ["photo", "drawing", "ai"] as const;
export type UploadKind = typeof uploadKinds[number];
export const uploadPath = /^reading\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/;
export const uploadId = /^up-[0-9a-f]{32}$/;
const uploadKeys = ["id", "stepId", "status", "source", "path", "sha256", "mime", "width", "height", "alt", "caption", "kind", "rights"];
export const uploadsOf = (payload: unknown): Record<string, unknown>[] =>
  plain(payload) && Array.isArray(payload.media) ? payload.media.filter((m): m is Record<string, unknown> => plain(m) && m.source === "upload") : [];
const pixels = (v: unknown) => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= maxUploadEdge;
// Empty while the teacher is still writing; sending needs the description, the type and the confirmation (the database checks that).
const draftText = (v: unknown, max: number) => typeof v === "string" && v.length <= max && !hasLinkOrTag(v);
const validUpload = (m: Record<string, unknown>) => onlyKeys(m, uploadKeys) && typeof m.id === "string" && uploadId.test(m.id) && m.status === "draft_present"
  && typeof m.path === "string" && uploadPath.test(m.path) && typeof m.sha256 === "string" && /^[0-9a-f]{64}$/.test(m.sha256) && m.mime === "image/jpeg"
  && pixels(m.width) && pixels(m.height) && draftText(m.alt, uploadLimits.alt) && draftText(m.caption, uploadLimits.caption)
  && (m.kind === "" || (uploadKinds as readonly unknown[]).includes(m.kind)) && typeof m.rights === "boolean";
function validUploads(payload: Record<string, unknown>): boolean {
  const uploads = uploadsOf(payload), steps = payload.steps as Record<string, unknown>[];
  const named = steps.flatMap(s => (Array.isArray(s.mediaIds) ? s.mediaIds as string[] : []).map(id => ({ step: s.id, id }))).filter(n => uploadId.test(n.id));
  if (uploads.length > uploadLimits.perLesson || !uploads.every(validUpload) || new Set(uploads.map(m => m.id)).size !== uploads.length) return false;
  if (named.length !== uploads.length || !uploads.every(m => named.filter(n => n.id === m.id && n.step === m.stepId).length === 1)) return false;
  return steps.every(s => !Array.isArray(s.mediaIds) || !(s.mediaIds as string[]).some(id => uploadId.test(id)) || s.mediaIds.length <= uploadLimits.perStep);
}

export function validReadingUnit(payload: Record<string, unknown>): boolean {
  if (!onlyKeys(payload, readingKeys)) return false;
  if (!str(payload.unitId, 1, 100) || !str(payload.revision, 1, 20) || typeof payload.locale !== "string" || !languageTag.test(payload.locale)) return false;
  if (!safeText(payload.title, 1, readingLimits.title) || !optText(payload.intro, readingLimits.other) || !optText(payload.audience, readingLimits.other) || !optText(payload.readTimeNote, readingLimits.other)) return false;
  if (!textOrList(payload.prerequisites) || !textOrList(payload.preparation) || !textOrList(payload.learningObjectives)) return false;
  // The unit is held back from learners without stop guidance, so it is required here too.
  if (payload.stopGuidance === undefined || payload.stopGuidance === "" || (Array.isArray(payload.stopGuidance) && payload.stopGuidance.length === 0) || !textOrList(payload.stopGuidance)) return false;
  if (payload.productionStatus !== undefined && !str(payload.productionStatus, 1, 40)) return false;
  if (payload.blockers !== undefined && !(Array.isArray(payload.blockers) && payload.blockers.length <= 20 && payload.blockers.every(b => typeof b === "string" && b.length <= 600))) return false;
  const steps = payload.steps, media = payload.media;
  if (!Array.isArray(steps) || steps.length < 1 || steps.length > readingLimits.steps || !Array.isArray(media) || media.length > 80 || !media.every(m => plain(m) && typeof m.id === "string")) return false;
  const seen = new Set<string>();
  for (const [index, step] of steps.entries()) {
    if (!plain(step) || !onlyKeys(step, stepKeys) || typeof step.id !== "string" || !stepId.test(step.id) || seen.has(step.id)) return false;
    seen.add(step.id);
    if (step.order !== index + 1 || !safeText(step.title, 1, readingLimits.title) || !safeText(step.body, 1, readingLimits.body)) return false;
    if (!optText(step.detail, readingLimits.other) || !optText(step.entry, readingLimits.other) || !optText(step.exit, readingLimits.other) || !optText(step.alternative, readingLimits.other) || !optText(step.stopCue, readingLimits.other)) return false;
    if (step.mediaIds !== undefined && !(Array.isArray(step.mediaIds) && step.mediaIds.length <= 8 && step.mediaIds.every(m => typeof m === "string"))) return false;
  }
  return validUploads(payload);
}

const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (plain(a) && plain(b)) { const ka = Object.keys(a).filter(k => a[k] !== undefined), kb = Object.keys(b).filter(k => b[k] !== undefined); return ka.length === kb.length && ka.every(k => same(a[k], b[k])); }
  return false;
};

// A new reading lesson (board BD-5): the teacher sends the text and, at most, their own uploaded images (BD-6). The id, revision and
// language are set by the database, so a request that names any of them is refused, as is a step that points at other media.
// The database limits a version to 24000 bytes of jsonb text, which writes a space after every colon and comma; Vietnamese letters
// take two or three bytes each, so counting characters is not enough.
export const contentByteLimit = 24000;
export function storedBytes(value: unknown): number {
  if (Array.isArray(value)) return 2 + value.reduce((sum: number, v) => sum + storedBytes(v), 0) + 2 * Math.max(0, value.length - 1);
  if (value && typeof value === "object") {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined);
    return 2 + entries.reduce((sum, [k, v]) => sum + storedBytes(k) + 2 + storedBytes(v), 0) + 2 * Math.max(0, entries.length - 1);
  }
  return new TextEncoder().encode(JSON.stringify(value)).length;
}
// A new lesson as the database will store it: the payload plus the fields it adds itself.
export const newReadingBytes = (payload: Record<string, unknown>, title: string): number =>
  storedBytes({ media: [], ...payload, title, unitId: "reading-0123456789abcdef", revision: "r1", locale: "vi-VN" });

export const newReadingKeys = ["title", "intro", "audience", "prerequisites", "preparation", "stopGuidance", "learningObjectives", "steps", "media"];
export function validNewReadingUnit(payload: unknown): boolean {
  if (!plain(payload) || !onlyKeys(payload, newReadingKeys)) return false;
  if (payload.media !== undefined && !(Array.isArray(payload.media) && payload.media.every(m => plain(m) && m.source === "upload"))) return false;
  if (!Array.isArray(payload.steps) || payload.steps.some(s => !plain(s) || "entry" in s || "exit" in s
    || (s.mediaIds !== undefined && !(Array.isArray(s.mediaIds) && s.mediaIds.every(id => typeof id === "string" && uploadId.test(id)))))) return false;
  return validReadingUnit({ media: [], ...payload, unitId: "new", revision: "r1", locale: "vi-VN" });
}

// A lesson a teacher wrote: no production notes from the library, and no image but the ones the teacher uploaded. Its images may change.
export const uploadsEditable = (previous: Record<string, unknown>): boolean => previous.productionStatus === undefined && previous.blockers === undefined
  && (previous.media === undefined || (Array.isArray(previous.media) && previous.media.every(m => plain(m) && m.source === "upload")));

// What a new version of a reading unit may change compared with the version before it: the learner-facing text and the steps' order,
// number and wording, plus the images of a lesson a teacher wrote. Identity, language, production notes, library images and every
// existing step's entry/exit stay as they were. Returns null when the change is allowed, otherwise a short reason.
export function readingEditProblem(previous: Record<string, unknown>, next: Record<string, unknown>): string | null {
  const images = uploadsEditable(previous);
  if (images && !(Array.isArray(next.media) && next.media.every(m => plain(m) && m.source === "upload"))) return "media_locked";
  for (const key of ["unitId", "revision", "locale", "readTimeNote", "productionStatus", "blockers", ...(images ? [] : ["media"])]) if (!same(previous[key], next[key])) return `${key}_locked`;
  const before = new Map((Array.isArray(previous.steps) ? previous.steps : []).filter(plain).map(s => [String(s.id), s]));
  for (const step of (Array.isArray(next.steps) ? next.steps : []) as Record<string, unknown>[]) {
    const old = before.get(String(step.id));
    if (old) { for (const key of ["entry", "exit", ...(images ? [] : ["mediaIds"])]) if (!same(old[key], step[key])) return `step_${key}_locked`; }
    else if ((typeof step.entry === "string" && step.entry !== "") || (typeof step.exit === "string" && step.exit !== "") || (!images && Array.isArray(step.mediaIds) && step.mediaIds.length > 0)) return "new_step_has_media";
  }
  return null;
}

// Display configuration (phase 2b). The database validates the same rules; this mirrors them so the Owner sees an error before a call.
export const discoverSections = ["editors_choice", "video_groups", "quick_find", "reading"] as const;
export type DisplayConfig = {
  discover_order: string[];
  policies: { show_teacher_names: boolean; ai_image_label: boolean };
  editors_choice: string[];
  review_rules: Record<"video_lesson" | "course_group" | "reading_unit" | "screen_text", { owner_self_review: boolean }>;
};
export function validDisplayConfig(config: unknown): config is DisplayConfig {
  if (!plain(config) || !onlyKeys(config, ["discover_order", "editors_choice", "policies", "review_rules"]) || Object.keys(config).length !== 4) return false;
  const order = config.discover_order;
  if (!Array.isArray(order) || order.length !== 4 || new Set(order).size !== 4 || !order.every(s => (discoverSections as readonly string[]).includes(s as string))) return false;
  // Product rule: video is the focus, so the video groups always stay above reading.
  if (order.indexOf("video_groups") > order.indexOf("reading")) return false;
  const p = config.policies;
  if (!plain(p) || Object.keys(p).length !== 2 || typeof p.show_teacher_names !== "boolean" || typeof p.ai_image_label !== "boolean") return false;
  const slots = config.editors_choice;
  if (!Array.isArray(slots) || slots.length > 3 || new Set(slots).size !== slots.length || !slots.every(s => typeof s === "string" && /^[a-z0-9_-]{1,80}$/.test(s))) return false;
  const rules = config.review_rules;
  if (!plain(rules) || Object.keys(rules).length !== 4) return false;
  return ["video_lesson", "course_group", "reading_unit", "screen_text"].every(k => {
    const r = rules[k];
    return plain(r) && Object.keys(r).length === 1 && typeof r.owner_self_review === "boolean";
  });
}
