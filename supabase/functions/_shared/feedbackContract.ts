// E4 user feedback (plan plans/active/2026-12-08-feedback-backend-1b.md; Owner boards E0c and E0d, 8/12): the one contract shared by
// the public Edge function `mcy-feedback`, the Owner actions in `owner-control-plane` and the learner/staff client
// (src/backend/feedbackClient.ts). No imports, so Deno, Vite and the Node tests all load it; nothing here may use an API that iOS 15.0
// Safari lacks (INC-001), because the client bundle includes it.
// Feedback is plain text the learner chose to send. It never goes to AI or to analytics, and no raw IP is ever stored.

export const FEEDBACK_KINDS = ["idea", "dislike", "bug"] as const;
export type FeedbackKind = typeof FEEDBACK_KINDS[number];
export const FEEDBACK_STATUSES = ["new", "triaged", "done"] as const;
export type FeedbackStatus = typeof FEEDBACK_STATUSES[number];

/** The same numbers the database enforces (migration 20261208100000_user_feedback.sql); the database stays the authority. */
export const FEEDBACK_LIMITS = {
  bodyMaxChars: 1000,
  ownerNoteMaxChars: 2000,
  accountPer24h: 5,
  guestPerDayPerBucket: 3,
  guestPerDayTotal: 200,
  /** Every signed-in (non-anonymous) account together, per Asia/Ho_Chi_Minh calendar day; refused with feedback_rate_limited. */
  accountPerDayTotal: 1000,
  pageSize: 25,
  maxPage: 10000,
  retentionMonths: 12,
  /** Bytes of the submit request body the Edge reads: 1000 four-byte characters as JSON.stringify writes them plus the other fields
   * (a sender that \u-escapes every character can exceed it and gets request_too_large). */
  submitMaxBytes: 8192,
} as const;

// Context the learner may include (switch "kèm thông tin màn hình"): a screen key, the app version and the UI locale. Same patterns
// as the database checks.
export const FEEDBACK_SCREEN_HINT = /^[a-z0-9][a-z0-9._/-]{0,63}$/;
export const FEEDBACK_APP_VERSION = /^[0-9A-Za-z][0-9A-Za-z.+-]{0,31}$/;
export const FEEDBACK_LOCALE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}$/;
export const FEEDBACK_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Code point ranges removed from feedback text: control characters (C0 except line feed, DEL, C1), soft hyphen, Arabic letter mark,
 * zero-width space, direction marks, line and paragraph separators, direction embeddings and overrides, word joiner and invisible
 * operators, direction isolates, byte order mark. The database (private.mcy_feedback_clean and the body/owner_note checks in
 * 20261208100000_user_feedback.sql) uses the same list, written as \x and \u escapes; tests/feedback-handler.test.mjs compares the
 * two. NUL is listed here only: Postgres text cannot hold it, so the database list starts at U+0001.
 */
export const FEEDBACK_STRIPPED_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x0000, 0x0009], [0x000b, 0x001f], [0x007f, 0x009f], [0x00ad, 0x00ad], [0x061c, 0x061c], [0x200b, 0x200b], [0x200e, 0x200f],
  [0x2028, 0x202e], [0x2060, 0x2064], [0x2066, 0x2069], [0xfeff, 0xfeff],
];
const hex4 = (code: number) => `\\u${(code + 0x10000).toString(16).slice(1)}`;
const STRIPPED = new RegExp(`[${FEEDBACK_STRIPPED_RANGES.map(([from, to]) => from === to ? hex4(from) : `${hex4(from)}-${hex4(to)}`).join("")}]`, "g");
const EDGES = /^[ \n]+|[ \n]+$/g;

/** Lone UTF-16 surrogates (which no database or JSON parser accepts as text) become U+FFFD; valid pairs stay. No lookbehind. */
function replaceLoneSurrogates(value: string): string {
  let out = "";
  let changed = false;
  for (let i = 0; i < value.length; i++) {
    const unit = value.charCodeAt(i);
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = i + 1 < value.length ? value.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) { out += value[i] + value[i + 1]; i++; continue; }
      out += "\ufffd"; changed = true; continue;
    }
    if (unit >= 0xdc00 && unit <= 0xdfff) { out += "\ufffd"; changed = true; continue; }
    out += value[i];
  }
  return changed ? out : value;
}

/** Lone surrogates to U+FFFD, Unicode NFC, CRLF/CR to LF, tab to space, the ranges above removed, spaces and line feeds trimmed. */
export function cleanFeedbackText(value: string): string {
  const whole = replaceLoneSurrogates(value);
  const composed = typeof whole.normalize === "function" ? whole.normalize("NFC") : whole;
  return composed.replace(/\r\n?/g, "\n").replace(/\t/g, " ").replace(STRIPPED, "").replace(EDGES, "");
}

/** Characters as the database counts them (code points, so an emoji counts once): Array.from, not String.length. */
export function countFeedbackChars(value: string): number {
  return Array.from(value).length;
}

export type FeedbackBodyCheck = { ok: true; body: string } | { ok: false; error: "feedback_body_empty" | "feedback_body_too_long" };
export function checkFeedbackBody(value: unknown): FeedbackBodyCheck {
  if (typeof value !== "string") return { ok: false, error: "feedback_body_empty" };
  const body = cleanFeedbackText(value);
  if (!body) return { ok: false, error: "feedback_body_empty" };
  if (countFeedbackChars(body) > FEEDBACK_LIMITS.bodyMaxChars) return { ok: false, error: "feedback_body_too_long" };
  return { ok: true, body };
}

/** What the client sends to `mcy-feedback`. `context` only when `includeContext` is true; `allowContact` true only when signed in. */
export type FeedbackContext = { screen?: string; appVersion?: string; locale?: string };
export type FeedbackSubmission = {
  requestId: string;
  kind: FeedbackKind;
  body: string;
  includeContext: boolean;
  context?: FeedbackContext;
  allowContact: boolean;
};
export const FEEDBACK_SUBMISSION_KEYS = ["requestId", "kind", "body", "includeContext", "context", "allowContact"] as const;
export const FEEDBACK_CONTEXT_KEYS = ["screen", "appVersion", "locale"] as const;

/** The answer to an accepted submission (also to a repeat of the same requestId, with duplicate true). */
export type FeedbackReceipt = { id: string; created_at: string; duplicate: boolean; contact_stored: boolean; context_stored: boolean };

/** One feedback row as the Owner sees it. No account id leaves the database: `from_account` says only whether one was signed in. */
export type FeedbackItem = {
  id: string; kind: FeedbackKind; body: string; status: FeedbackStatus; owner_note: string | null; revision: number;
  created_at: string; updated_at: string; from_account: boolean; contact_email: string | null;
  screen_hint: string | null; app_version: string | null; locale: string | null;
};
export type FeedbackPage = {
  items: FeedbackItem[]; total: number; page: number; page_size: number;
  status_counts: Record<FeedbackStatus, number>; purged: number;
};

/** Stable error codes of the public submit path. A database message is never echoed beyond these. */
export const FEEDBACK_SUBMIT_ERRORS = [
  "origin_not_allowed", "method_not_allowed", "unsupported_media_type", "request_too_large", "request_timeout", "invalid_request",
  "feedback_body_empty", "feedback_body_too_long", "contact_requires_account", "authentication_invalid", "account_blocked",
  "feedback_rate_limited", "feedback_request_conflict", "unavailable",
] as const;
export type FeedbackSubmitError = typeof FEEDBACK_SUBMIT_ERRORS[number];

/** Stable error codes of the Owner actions (owner-control-plane). */
export const FEEDBACK_OWNER_ERRORS = [
  "invalid_request", "invalid_filter", "invalid_feedback_update", "owner_note_too_long", "feedback_not_found", "feedback_changed",
  "owner_access_required", "feedback_unavailable",
  // "Chép email" (owner_feedback_copy_contact, migration 20261209090000_owner_contact_copy_audit.sql): 409 no contact left, 429 limit.
  "contact_not_allowed", "contact_copy_rate_limited",
] as const;
export type FeedbackOwnerError = typeof FEEDBACK_OWNER_ERRORS[number];

// DRAFT learner copy (Vietnamese). Only `feedback_rate_limited` is the text of the Owner-approved board E0c; every other line is a
// draft the Owner has not approved and must be reviewed with the wave that shows it (no UI uses this file yet).
export const FEEDBACK_COPY_DRAFT_VI: Record<"sent" | "duplicate" | FeedbackSubmitError | "network", string> = {
  sent: "Đã gửi góp ý. Cảm ơn bạn.",
  duplicate: "Góp ý này đã được gửi trước đó.",
  feedback_rate_limited: "Đã đạt giới hạn góp ý trong 24 giờ. Thử lại sau.",
  feedback_body_empty: "Hãy viết vài chữ trước khi gửi.",
  feedback_body_too_long: "Góp ý dài hơn 1000 ký tự. Hãy rút gọn một chút.",
  contact_requires_account: "Cần đăng nhập để chúng mình có thể liên hệ lại.",
  authentication_invalid: "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại rồi gửi.",
  account_blocked: "Tài khoản này hiện chưa gửi được góp ý.",
  feedback_request_conflict: "Chưa gửi được góp ý. Thử lại sau.",
  origin_not_allowed: "Chưa gửi được góp ý. Thử lại sau.",
  method_not_allowed: "Chưa gửi được góp ý. Thử lại sau.",
  unsupported_media_type: "Chưa gửi được góp ý. Thử lại sau.",
  request_too_large: "Góp ý dài hơn 1000 ký tự. Hãy rút gọn một chút.",
  request_timeout: "Chưa gửi được góp ý. Kiểm tra kết nối rồi thử lại.",
  invalid_request: "Chưa gửi được góp ý. Thử lại sau.",
  unavailable: "Chưa gửi được góp ý. Thử lại sau.",
  network: "Chưa gửi được góp ý. Kiểm tra kết nối rồi thử lại.",
};

const plain = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === "string";
const optionalText = (value: unknown): value is string | null => value === null || typeof value === "string";
const count = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;
const kind = (value: unknown): value is FeedbackKind => typeof value === "string" && (FEEDBACK_KINDS as readonly string[]).indexOf(value) !== -1;
export const isFeedbackStatus = (value: unknown): value is FeedbackStatus =>
  typeof value === "string" && (FEEDBACK_STATUSES as readonly string[]).indexOf(value) !== -1;
export const isFeedbackKind = kind;

/** A receipt exactly as the contract says, or null. Used by the Edge on the database answer and by the client on the Edge answer. */
export function readFeedbackReceipt(value: unknown): FeedbackReceipt | null {
  if (!plain(value) || !text(value.id) || !FEEDBACK_UUID.test(value.id) || !text(value.created_at)
    || typeof value.duplicate !== "boolean" || typeof value.contact_stored !== "boolean" || typeof value.context_stored !== "boolean") return null;
  return { id: value.id, created_at: value.created_at, duplicate: value.duplicate, contact_stored: value.contact_stored, context_stored: value.context_stored };
}

/** One Owner item with exactly the contract keys (anything else the database might add is dropped), or null. */
export function readFeedbackItem(value: unknown): FeedbackItem | null {
  if (!plain(value) || !text(value.id) || !FEEDBACK_UUID.test(value.id) || !kind(value.kind) || !text(value.body)
    || !isFeedbackStatus(value.status) || !optionalText(value.owner_note) || !count(value.revision) || value.revision < 1
    || !text(value.created_at) || !text(value.updated_at) || typeof value.from_account !== "boolean" || !optionalText(value.contact_email)
    || !optionalText(value.screen_hint) || !optionalText(value.app_version) || !optionalText(value.locale)) return null;
  return {
    id: value.id, kind: value.kind, body: value.body, status: value.status, owner_note: value.owner_note, revision: value.revision,
    created_at: value.created_at, updated_at: value.updated_at, from_account: value.from_account, contact_email: value.contact_email,
    screen_hint: value.screen_hint, app_version: value.app_version, locale: value.locale,
  };
}

export function readFeedbackPage(value: unknown): FeedbackPage | null {
  if (!plain(value) || !Array.isArray(value.items) || !count(value.total) || !count(value.page) || value.page < 1
    || value.page_size !== FEEDBACK_LIMITS.pageSize || !count(value.purged) || !plain(value.status_counts)) return null;
  const counts = value.status_counts;
  if (!count(counts.new) || !count(counts.triaged) || !count(counts.done)) return null;
  const items: FeedbackItem[] = [];
  for (const raw of value.items) {
    const item = readFeedbackItem(raw);
    if (!item) return null;
    items.push(item);
  }
  if (items.length > FEEDBACK_LIMITS.pageSize) return null;
  return { items, total: value.total, page: value.page, page_size: FEEDBACK_LIMITS.pageSize,
    status_counts: { new: counts.new, triaged: counts.triaged, done: counts.done }, purged: value.purged };
}
