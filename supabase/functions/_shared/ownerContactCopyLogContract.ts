// "Nhật ký email" (plan plans/active/2026-12-09-contact-copy-log-viewer.md, board E0f approved by the Owner 10/12): the request
// and answer shape shared by the migration 20261210000200_owner_contact_copy_log_viewer.sql (LOCAL DRAFT), the owner-control-plane
// action `owner_contact_copy_log` and the Owner screen (src/staff/ContactCopyLogPanel.tsx).
// No imports, so Deno, Vite and the Node tests all load it; nothing here may use an API that iOS 15.0 Safari lacks (INC-001).
// The answer never holds an email, feedback text or a full account id; this reader refuses one that has a key outside the
// contract or a value of the wrong shape (the Edge then answers 503 and the screen shows its error state). Free text that a
// person wrote (a learner's display name, a programme title) never fails the page: an unusable one degrades to null on that
// row, so the screen shows the short code or its existing "đã xóa" line instead.

export const CONTACT_LOG_SOURCES = ["program_member", "feedback"] as const;
export type ContactLogSource = typeof CONTACT_LOG_SOURCES[number];
export const CONTACT_LOG_RANGES = ["7d", "30d", "12m"] as const;
export type ContactLogRange = typeof CONTACT_LOG_RANGES[number];
export type ContactLogCursor = { before_at: string; before_id: string };
export type ContactLogFeedbackKind = "bug" | "dislike" | "idea";

/** 50 rows per page (the database accepts 1..100); the default window is 30 days. */
export const CONTACT_LOG_LIMITS = { pageSize: 50, maxPage: 100, nameMax: 80, titleMax: 120 } as const;
export const CONTACT_LOG_DEFAULT_RANGE: ContactLogRange = "30d";

export type ContactLogItem = {
  id: string;
  created_at: string;
  source: ContactLogSource;
  program_id: string | null;
  program_title: string | null;
  feedback_id: string | null;
  feedback_kind: ContactLogFeedbackKind | null;
  target_gone: boolean;
  subject_code: string | null;
  subject_name: string | null;
  subject_contact_off: boolean;
  by_me: boolean;
  owner_code: string | null;
  owner_deleted: boolean;
};

export type ContactLogPage = {
  items: ContactLogItem[];
  next: ContactLogCursor | null;
  mine_24h: number;
  per_day: number;
  totals: { program_member: number; feedback: number };
  other_copiers: boolean;
  since: string;
};

/** What the screen sends (the Edge turns `range` into a window start and always asks for one page of 50). */
export type ContactLogRequest = {
  action: "owner_contact_copy_log";
  source?: ContactLogSource | null;
  range?: ContactLogRange;
  mine?: boolean;
  before?: ContactLogCursor | null;
};

// ISO time as Postgres writes a timestamptz into jsonb (checked by shape, not Date.parse, which differs between engines).
export const CONTACT_LOG_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:\d{2})?)$/;
export const CONTACT_LOG_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CODE = /^[0-9a-f]{8}$/;
// Same rule as the database: no "@", no control or invisible format characters.
const UNSAFE_NAME = /[@\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b\u200e-\u200f\u2028-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/;
// Unicode spaces the database trims from the edges of a name (as JavaScript trim does, minus the characters UNSAFE_NAME refuses).
const EDGE_SPACE = /^[ \u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]|[ \u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]$/;
const KINDS = ["bug", "dislike", "idea"];
const ITEM_KEYS = "by_me,created_at,feedback_id,feedback_kind,id,owner_code,owner_deleted,program_id,program_title,source,subject_code,"
  + "subject_contact_off,subject_name,target_gone";
const PAGE_KEYS = "items,mine_24h,next,other_copiers,per_day,since,totals";

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const keysOf = (value: Record<string, unknown>) => Object.keys(value).sort().join(",");
const count = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 2147483647;
const uuid = (value: unknown): value is string => typeof value === "string" && CONTACT_LOG_UUID.test(value);
const time = (value: unknown): value is string => typeof value === "string" && CONTACT_LOG_TIME.test(value);
const codeOrNull = (value: unknown) => value === null || (typeof value === "string" && CODE.test(value));
/** Length in code points, as Postgres char_length counts (an emoji is one, not two UTF-16 units). */
export const codePoints = (value: string) => Array.from(value).length;
/** The learner's name as the database emits it, or null when it is not one (the row then shows only the short code). */
export function usableContactLogName(value: unknown): string | null {
  if (typeof value !== "string" || value.trim() !== value || EDGE_SPACE.test(value) || UNSAFE_NAME.test(value)) return null;
  const length = codePoints(value);
  return length >= 1 && length <= CONTACT_LOG_LIMITS.nameMax ? value : null;
}
/** A programme title as the database stores it (trimmed, 1..120 code points), or null. */
export function usableContactLogTitle(value: unknown): string | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const length = codePoints(value);
  return length >= 1 && length <= CONTACT_LOG_LIMITS.titleMax ? value : null;
}

export const isContactLogSource = (value: unknown): value is ContactLogSource => value === "program_member" || value === "feedback";
export const isContactLogRange = (value: unknown): value is ContactLogRange => value === "7d" || value === "30d" || value === "12m";

export function readContactLogCursor(value: unknown): ContactLogCursor | null {
  if (!isObject(value) || keysOf(value) !== "before_at,before_id") return null;
  return time(value.before_at) && uuid(value.before_id) ? { before_at: value.before_at, before_id: value.before_id } : null;
}

function readItem(value: unknown): ContactLogItem | null {
  if (!isObject(value) || keysOf(value) !== ITEM_KEYS) return null;
  const v = value;
  if (!uuid(v.id) || !time(v.created_at) || !isContactLogSource(v.source)) return null;
  for (const flag of [v.target_gone, v.subject_contact_off, v.by_me, v.owner_deleted]) if (typeof flag !== "boolean") return null;
  if (!codeOrNull(v.subject_code) || !codeOrNull(v.owner_code)) return null;
  if (v.source === "program_member") {
    if (!uuid(v.program_id) || v.feedback_id !== null || v.feedback_kind !== null) return null;
  } else {
    // Feedback rows: code and kind only, never a name or a programme.
    if (v.program_id !== null || v.program_title !== null || !uuid(v.feedback_id) || v.subject_name !== null) return null;
    if (v.subject_contact_off !== false) return null;
  }
  // Free text degrades per row (never the whole page): an unusable name shows only the code, an unusable title or kind the
  // existing "đã xóa" line.
  const programTitle = v.source === "program_member" && v.program_title !== null ? usableContactLogTitle(v.program_title) : null;
  const subjectName = v.source === "program_member" && v.subject_name !== null ? usableContactLogName(v.subject_name) : null;
  const kind = v.feedback_kind !== null && KINDS.indexOf(v.feedback_kind as string) !== -1 ? v.feedback_kind as ContactLogFeedbackKind : null;
  // A name or a contact note needs a learner; "mine" rows carry no Owner code; a deleted Owner is neither.
  if (v.subject_code === null && (v.subject_name !== null || v.subject_contact_off)) return null;
  if (v.subject_name !== null && v.subject_contact_off) return null;
  if (v.by_me && (v.owner_code !== null || v.owner_deleted)) return null;
  if (v.owner_deleted && v.owner_code !== null) return null;
  if (!v.by_me && !v.owner_deleted && v.owner_code === null) return null;
  return {
    id: v.id, created_at: v.created_at, source: v.source,
    program_id: v.program_id as string | null, program_title: programTitle,
    feedback_id: v.feedback_id as string | null, feedback_kind: kind,
    target_gone: v.target_gone as boolean, subject_code: v.subject_code as string | null, subject_name: subjectName,
    subject_contact_off: v.subject_contact_off as boolean, by_me: v.by_me as boolean, owner_code: v.owner_code as string | null,
    owner_deleted: v.owner_deleted as boolean,
  };
}

/** One log page exactly as the contract describes it, or null. */
export function readContactLogPage(data: unknown): ContactLogPage | null {
  if (!isObject(data) || keysOf(data) !== PAGE_KEYS) return null;
  if (!Array.isArray(data.items) || data.items.length > CONTACT_LOG_LIMITS.maxPage) return null;
  const items: ContactLogItem[] = [];
  const seen: Record<string, true> = {};
  for (const raw of data.items) {
    const item = readItem(raw);
    if (!item || seen[item.id]) return null;
    seen[item.id] = true;
    items.push(item);
  }
  const next = data.next === null ? null : readContactLogCursor(data.next);
  if (data.next !== null && !next) return null;
  // The cursor is the last row of a non-empty page.
  if (next && (!items.length || items[items.length - 1].id !== next.before_id || items[items.length - 1].created_at !== next.before_at)) return null;
  if (!count(data.mine_24h) || !count(data.per_day) || data.per_day < 1 || typeof data.other_copiers !== "boolean" || !time(data.since)) return null;
  const totals = data.totals;
  if (!isObject(totals) || keysOf(totals) !== "feedback,program_member" || !count(totals.program_member) || !count(totals.feedback)) return null;
  return {
    items, next, mine_24h: data.mine_24h, per_day: data.per_day,
    totals: { program_member: totals.program_member, feedback: totals.feedback }, other_copiers: data.other_copiers, since: data.since,
  };
}
