// The Owner's review queue after a teacher withdraws media agreement part A (Owner Q4, boards TM8-TM11 approved 21/12/2026; plan
// plans/active/2026-12-20-teacher-media-agreement.md sections 16-17). Shared by the Edge actions in teacherWithdrawalQueue.ts, the
// staff pages (Owner TM8-TM9, teacher TM10) and the Node tests. The database side is the draft migration
// 20261222024433_teacher_media_agreement.sql (applied to staging 22/12/2026, remote version 20261222024433). No imports, so Deno, Vite and the Node tests all load it;
// nothing here may use an API that iOS 15.0 Safari lacks (INC-001).

export const WITHDRAWAL_OWNER_ACTIONS = ["list_withdrawal_cases", "withdrawal_summary", "decide_withdrawal_item"] as const;
export const WITHDRAWAL_TEACHER_ACTIONS = ["list_my_withdrawal_items"] as const;

export const WITHDRAWAL_ITEM_KINDS = ["lesson", "live_class", "proposal"] as const;
export const WITHDRAWAL_ITEM_STATES = ["waiting", "removed", "kept"] as const;
export const WITHDRAWAL_CASE_STATUSES = ["pending", "handled"] as const;
export const WITHDRAWAL_DECISIONS = ["remove", "keep"] as const;
/** The Owner's reason: required, 1-500 characters (JavaScript length, as the database counts code points the screen may show fewer). */
export const WITHDRAWAL_REASON_MAX = 500;

/** Error codes of the queue actions (besides the planes' shared 403 mfa_* and 503 codes). */
export const WITHDRAWAL_ERRORS = {
  invalid: "invalid_withdrawal_request", // 400: body shape, reason length, unknown filter / decision / state
  notAllowed: "withdrawal_decision_not_allowed", // 400: 'remove' on a live class or a proposal (keep only)
  notFound: "withdrawal_item_not_found", // 404
  changed: "withdrawal_item_changed", // 409: expected_state is not the item's state now (reload, then decide again)
  ownerOnly: "owner_access_required", // 403
  workspaceOnly: "workspace_access_required", // 403 (teacher list: not a teacher, invitee or former teacher holding agreement rows)
} as const;

export type WithdrawalItemKind = (typeof WITHDRAWAL_ITEM_KINDS)[number];
export type WithdrawalItemState = (typeof WITHDRAWAL_ITEM_STATES)[number];
export type WithdrawalCaseStatus = (typeof WITHDRAWAL_CASE_STATUSES)[number];
export type WithdrawalDecision = (typeof WITHDRAWAL_DECISIONS)[number];

/** The teacher's view of one item: never the Owner's reason or the decision time (TM11 Q2). */
export type WithdrawalTeacherItem = { item_id: string; kind: WithdrawalItemKind; title: string; state: WithdrawalItemState };
/** The Owner's view of one item: the latest decision's time and reason (both null while waiting). */
export type WithdrawalOwnerItem = WithdrawalTeacherItem & { decided_at: string | null; reason: string | null };
export type WithdrawalCase = {
  case_id: string;
  teacher_user_id: string;
  withdrawn_at: string;
  status: WithdrawalCaseStatus;
  reagreed_at: string | null;
  items: WithdrawalOwnerItem[];
};
export type WithdrawalSummary = { pending_cases: number; pending_items: number };
export type WithdrawalCaseList = WithdrawalSummary & { cases: WithdrawalCase[] };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ITEM_ID = /^[a-z0-9_-]{1,80}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:\d{2})?)$/;
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const oneOf = (list: readonly string[], v: unknown): boolean => typeof v === "string" && list.indexOf(v) >= 0;
const time = (v: unknown): boolean => typeof v === "string" && TIME.test(v);
const count = (v: unknown): boolean => typeof v === "number" && Number.isInteger(v) && v >= 0;

function keysExactly(v: Record<string, unknown>, keys: readonly string[]): boolean {
  const own = Object.keys(v);
  return own.length === keys.length && keys.every(k => own.indexOf(k) >= 0);
}

/** A queue item id: a lesson's content item id, or a live class / proposal uuid. */
export function isWithdrawalItemId(v: unknown): v is string {
  return typeof v === "string" && ITEM_ID.test(v);
}

/** A reason the database accepts: 1-500 characters and not only spaces. */
export function isWithdrawalReason(v: unknown): v is string {
  return typeof v === "string" && v.length >= 1 && v.length <= WITHDRAWAL_REASON_MAX && v.trim().length > 0;
}

export function isWithdrawalTeacherItem(v: unknown): v is WithdrawalTeacherItem {
  return plain(v) && keysExactly(v, ["item_id", "kind", "title", "state"]) && isWithdrawalItemId(v.item_id)
    && oneOf(WITHDRAWAL_ITEM_KINDS, v.kind) && typeof v.title === "string" && v.title.length >= 1 && v.title.length <= 200
    && oneOf(WITHDRAWAL_ITEM_STATES, v.state);
}

export function isWithdrawalOwnerItem(v: unknown): v is WithdrawalOwnerItem {
  if (!plain(v) || !keysExactly(v, ["item_id", "kind", "title", "state", "decided_at", "reason"])) return false;
  const { decided_at: decidedAt, reason, ...teacher } = v;
  if (!isWithdrawalTeacherItem(teacher)) return false;
  if (v.state === "waiting") return decidedAt === null && reason === null;
  // A live class or a proposal is never 'removed' (keep only).
  if (v.state === "removed" && v.kind !== "lesson") return false;
  return time(decidedAt) && isWithdrawalReason(reason);
}

export function isWithdrawalSummary(v: unknown): v is WithdrawalSummary {
  return plain(v) && keysExactly(v, ["pending_cases", "pending_items"]) && count(v.pending_cases) && count(v.pending_items);
}

export function isWithdrawalCase(v: unknown): v is WithdrawalCase {
  if (!plain(v) || !keysExactly(v, ["case_id", "teacher_user_id", "withdrawn_at", "status", "reagreed_at", "items"])) return false;
  if (typeof v.case_id !== "string" || !UUID.test(v.case_id) || typeof v.teacher_user_id !== "string" || !UUID.test(v.teacher_user_id)) return false;
  if (!time(v.withdrawn_at) || !oneOf(WITHDRAWAL_CASE_STATUSES, v.status) || !(v.reagreed_at === null || time(v.reagreed_at))) return false;
  if (!Array.isArray(v.items) || v.items.length > 1000 || !v.items.every(isWithdrawalOwnerItem)) return false;
  // 'pending' = not re-agreed and at least one item still waiting; everything else is 'handled'.
  const waiting = v.items.some(i => (i as WithdrawalOwnerItem).state === "waiting");
  return v.status === (v.reagreed_at === null && waiting ? "pending" : "handled");
}

export function isWithdrawalCaseList(v: unknown): v is WithdrawalCaseList {
  if (!plain(v) || !keysExactly(v, ["cases", "pending_cases", "pending_items"])) return false;
  return count(v.pending_cases) && count(v.pending_items) && Array.isArray(v.cases) && v.cases.length <= 200 && v.cases.every(isWithdrawalCase);
}

export function isWithdrawalTeacherList(v: unknown): v is { items: WithdrawalTeacherItem[] } {
  return plain(v) && keysExactly(v, ["items"]) && Array.isArray(v.items) && v.items.length <= 500 && v.items.every(isWithdrawalTeacherItem);
}

/** The database's decide answer: {changed, replayed, hidden, item}. */
export function isWithdrawalDecideAnswer(v: unknown): v is { changed: boolean; replayed: boolean; hidden: number; item: WithdrawalOwnerItem } {
  return plain(v) && keysExactly(v, ["changed", "replayed", "hidden", "item"]) && typeof v.changed === "boolean"
    && typeof v.replayed === "boolean" && count(v.hidden) && isWithdrawalOwnerItem(v.item);
}
