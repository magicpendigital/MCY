// LC2 part 2: teachers propose classes, the Owner opens them (plan plans/active/2026-12-11-lc2-proposals-backend.md; Owner
// answers Q1-Q7 on 5/12 in plans/active/2026-12-05-lc2-teacher-created-classes.md). The request rules and the answer shape shared
// by the migration 20261211000200_lc2_teacher_proposals.sql (LOCAL DRAFT, not applied), the Edge actions in liveProposals.ts and
// a later staff screen. No imports, so Deno, Vite and the Node tests all load it; nothing here may use an API that iOS 15.0 Safari
// lacks (INC-001).
// - The teacher's note is for the Owner only (Q7): a teacher-side answer that holds a note, a teacher id or a teacher name is
//   refused here (the Edge then answers 503), so a database mistake cannot leak it.
// - Teacher text is untrusted: cleanProposalText is the same rule as private.mcy_live_clean_text (the rehearsal compares both).

export const LIVE_PROPOSAL_KINDS = ["group", "pt_1_1"] as const;
export type LiveProposalKind = typeof LIVE_PROPOSAL_KINDS[number];
export const LIVE_PROPOSAL_STATUSES = ["pending", "opened", "declined", "withdrawn"] as const;
export type LiveProposalStatus = typeof LIVE_PROPOSAL_STATUSES[number];
/** Q6: the fixed decline reasons (same list as the table check and mcy_owner_live_proposal_decide). */
export const LIVE_PROPOSAL_DECLINE_CODES = ["schedule_conflict", "course_not_ready", "capacity", "pricing_pending", "other"] as const;
export type LiveProposalDeclineCode = typeof LIVE_PROPOSAL_DECLINE_CODES[number];
/** Q5 limits and the field bounds (constants in the migration). */
export const LIVE_PROPOSAL_LIMITS = {
  pendingMax: 10, dailyWritesMax: 20, titleMax: 120, noteMax: 300, rawTextMax: 2000, sessions: [1, 200], capacity: [1, 500],
  durationMinutes: [15, 240], planAheadDays: 366, readMax: 200,
} as const;

/** Error names the Edge may answer for proposal actions, by HTTP status. Anything else becomes 503 live_unavailable. */
export const LIVE_PROPOSAL_ERRORS = {
  conflict: ["stale_revision", "proposal_closed", "idempotency_key_reused"],
  limit: ["proposal_limit_reached"],
  forbidden: ["teacher_required", "owner_required", "staff_required", "account_blocked", "actor_required", "teacher_proposals_disabled"],
  notFound: ["proposal_not_found"],
  invalid: ["invalid_request", "course_not_owned", "course_not_reviewed", "course_not_found", "teacher_not_active", "paid_sessions_required",
    "auto_max_days_too_short", "pt_1_1_max_is_one"],
} as const;

// Dropped: C0 controls except tab/LF/CR, DEL, C1 except NEL, soft hyphen, combining grapheme joiner, Arabic letter mark, Hangul
// fillers, Mongolian vowel separator, zero-width and bidi marks, bidi embeddings/overrides, word joiner, invisible operators, bidi
// isolates, braille blank, variation selectors, BOM, tag characters. (The list in the migration comment, in the same order.)
const INVISIBLE = /[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F-\u0084\u0086-\u009F\u00AD\u034F\u061C\u115F\u1160\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\u2800\u3164\uFE00-\uFE0F\uFEFF\uFFA0\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]/gu;
// NEL, line separator, paragraph separator -> LF.
const LINE_BREAKS = /[\u0085\u2028\u2029]/g;
// Tab, CR and the Unicode space separators -> a plain space (LF too on one-line text).
const SPACES = /[\t\r\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g;
const SPACES_ONE_LINE = /[\n\t\r\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g;
// A title must hold a letter or digit. SQL ([[:alnum:]]) is authoritative; on staging (ICU locale) it means letters and decimal
// digits (u_isalnum: \p{L} and \p{Nd}), so letter-numbers such as Roman numerals (\p{Nl}) do not count on either side. Other
// engines or Unicode versions may still differ on rare characters; then one side or the other answers 400 invalid_request.
const LETTER_OR_DIGIT = /[\p{L}\p{Nd}]/u;
export const codePoints = (value: string) => Array.from(value).length;

/** Same rule and order as private.mcy_live_clean_text, NFC included (so length limits count NFC code points): '' when nothing is
 *  left (the database stores null). */
export function cleanProposalText(value: string, multiline: boolean): string {
  return value.replace(/\r\n/g, "\n").replace(INVISIBLE, "").replace(LINE_BREAKS, "\n").replace(multiline ? SPACES : SPACES_ONE_LINE, " ")
    .normalize("NFC").replace(/^[ \n]+/, "").replace(/[ \n]+$/, "");
}
/** A cleaned title is usable only with at least one letter or digit (not only punctuation, symbols or emoji). */
export const hasLetterOrDigit = (value: string) => LETTER_OR_DIGIT.test(value);

export type LiveProposal = {
  id: string; kind: LiveProposalKind; title: string; course_item_id: string; course_title: string | null;
  desired_sessions: number | null; desired_capacity: number | null; planned_first_session_at: string | null; duration_minutes: number | null;
  status: LiveProposalStatus; decline_reason_code: LiveProposalDeclineCode | null; cohort_id: string | null; has_note: boolean;
  revision: number; created_at: string; updated_at: string; closed_at: string | null;
  /** Owner view only (teacher_name is public.teachers.public_name, which has no length limit). */
  teacher_id?: string; teacher_name?: string | null; note?: string | null;
};
export type LiveProposalView = "teacher" | "owner";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// ISO time as Postgres writes a timestamptz into jsonb.
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:\d{2})?)$/;
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown, max: number) => typeof v === "string" && codePoints(v) <= max;
const orNull = (v: unknown, test: (x: unknown) => boolean) => v === null || test(v);
const int = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const uuid = (v: unknown) => typeof v === "string" && UUID.test(v);
const time = (v: unknown) => typeof v === "string" && TIME.test(v);
const oneOf = (list: readonly string[]) => (v: unknown) => typeof v === "string" && list.indexOf(v) >= 0;
const onlyKeys = (v: Record<string, unknown>, keys: readonly string[]) => Object.keys(v).every(k => keys.indexOf(k) >= 0);

const BASE_KEYS = ["id", "kind", "title", "course_item_id", "course_title", "desired_sessions", "desired_capacity", "planned_first_session_at",
  "duration_minutes", "status", "decline_reason_code", "cohort_id", "has_note", "revision", "created_at", "updated_at", "closed_at"] as const;
const OWNER_KEYS = [...BASE_KEYS, "teacher_id", "teacher_name", "note"] as const;

/** One proposal as the database emits it for that view (extra keys allowed only where named, e.g. replayed). */
export function isLiveProposal(v: unknown, view: LiveProposalView, extra: readonly string[] = []): v is LiveProposal {
  if (!plain(v) || !onlyKeys(v, [...(view === "owner" ? OWNER_KEYS : BASE_KEYS), ...extra])) return false;
  if (!BASE_KEYS.every(k => k in v)) return false;
  if (view === "owner" && !(uuid(v.teacher_id) && orNull(v.teacher_name, x => str(x, 10000)) && orNull(v.note, x => str(x, LIVE_PROPOSAL_LIMITS.noteMax)))) return false;
  const [sMin, sMax] = LIVE_PROPOSAL_LIMITS.sessions, [cMin, cMax] = LIVE_PROPOSAL_LIMITS.capacity, [dMin, dMax] = LIVE_PROPOSAL_LIMITS.durationMinutes;
  return uuid(v.id) && oneOf(LIVE_PROPOSAL_KINDS)(v.kind) && str(v.title, LIVE_PROPOSAL_LIMITS.titleMax) && typeof v.course_item_id === "string"
    && /^[a-z0-9_-]{1,80}$/.test(v.course_item_id) && orNull(v.course_title, x => str(x, 500))
    && orNull(v.desired_sessions, x => int(x, sMin, sMax)) && orNull(v.desired_capacity, x => int(x, cMin, cMax))
    && orNull(v.planned_first_session_at, time) && orNull(v.duration_minutes, x => int(x, dMin, dMax))
    && oneOf(LIVE_PROPOSAL_STATUSES)(v.status) && orNull(v.decline_reason_code, oneOf(LIVE_PROPOSAL_DECLINE_CODES))
    && (v.status === "declined") === (v.decline_reason_code !== null) && orNull(v.cohort_id, uuid) && (v.status === "opened") === (v.cohort_id !== null)
    && typeof v.has_note === "boolean" && int(v.revision, 1, 2147483647) && time(v.created_at) && time(v.updated_at)
    && orNull(v.closed_at, time) && (v.status === "pending") === (v.closed_at === null);
}

/** The answer of save, withdraw (teacher view) or decide (owner view; open adds the LC0 cohort object). */
export function isLiveProposalAnswer(v: unknown, view: LiveProposalView): boolean {
  if (!isLiveProposal(v, view, ["replayed", "cohort"])) return false;
  const r = v as Record<string, unknown>;
  return typeof r.replayed === "boolean" && (view === "owner" || !("cohort" in r)) && (!("cohort" in r) || (plain(r.cohort) && r.cohort.id === r.cohort_id));
}

export function isLiveProposalSettings(v: unknown): boolean {
  return plain(v) && onlyKeys(v, ["live_enabled", "teacher_proposals_enabled", "revision", "replayed"]) && typeof v.live_enabled === "boolean"
    && typeof v.teacher_proposals_enabled === "boolean" && int(v.revision, 1, 2147483647) && typeof v.replayed === "boolean";
}

/** mcy_live_proposals_read: a teacher's own list (off: {enabled:false}) or the Owner's list with the switches. */
export function isLiveProposalsRead(v: unknown): boolean {
  if (!plain(v) || typeof v.enabled !== "boolean") return false;
  const list = (x: unknown, view: LiveProposalView) => Array.isArray(x) && x.length <= LIVE_PROPOSAL_LIMITS.readMax && x.every(p => isLiveProposal(p, view));
  if (v.role === "teacher") {
    if (!v.enabled) return onlyKeys(v, ["enabled", "role"]);
    const limits = v.limits, courses = v.courses;
    return onlyKeys(v, ["enabled", "role", "limits", "courses", "proposals"]) && plain(limits)
      && onlyKeys(limits, ["pending_max", "daily_writes_max", "pending", "writes_24h"]) && limits.pending_max === LIVE_PROPOSAL_LIMITS.pendingMax
      && limits.daily_writes_max === LIVE_PROPOSAL_LIMITS.dailyWritesMax && int(limits.pending, 0, 100000) && int(limits.writes_24h, 0, 100000)
      && Array.isArray(courses) && courses.length <= 100
      && courses.every(c => plain(c) && onlyKeys(c, ["item_id", "title"]) && typeof c.item_id === "string" && orNull(c.title, x => str(x, 500)))
      && list(v.proposals, "teacher");
  }
  if (v.role !== "owner") return false;
  const s = v.settings;
  return onlyKeys(v, ["enabled", "role", "settings", "proposals"]) && plain(s) && onlyKeys(s, ["live_enabled", "teacher_proposals_enabled", "revision"])
    && typeof s.live_enabled === "boolean" && typeof s.teacher_proposals_enabled === "boolean" && int(s.revision, 1, 2147483647)
    && list(v.proposals, "owner");
}
