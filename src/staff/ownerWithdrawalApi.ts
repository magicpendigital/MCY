import { backendConfigured, getAccountBoundSupabaseClient } from "../backend/supabase";
import { timeoutSignal } from "../compat";
import { announceStaffMfa } from "./staffMfa";
import {
  isWithdrawalItem, isWithdrawalList, isWithdrawalSummary,
  type WithdrawalDecision, type WithdrawalFilter, type WithdrawalItem, type WithdrawalItemState, type WithdrawalList, type WithdrawalSummary,
} from "./ownerWithdrawalModel";

// TM8 and TM9: the Owner's three actions of `owner-control-plane` for the queue after a teacher withdrew part A (contract in plan
// plans/active/2026-12-20-teacher-media-agreement.md, section 16). Every answer is checked before the screens use it; a shape that does not
// match is "service unavailable", never guessed. Kept apart from teacherAgreementApi.ts on purpose (the teacher-side screens live there).

/** `network`: no answer arrived at all (offline, aborted, timed out); nothing can be said about what the server did. */
export type WithdrawalFailure = { code: string; network: boolean };
export type WithdrawalResult<T> = { ok: true; value: T } | { ok: false; failure: WithdrawalFailure };

/** Reads give up after this long; a decision carries no deadline (its request id makes sending it again safe). */
export const WITHDRAWAL_READ_TIMEOUT_MS = 8000;

const unavailable = (): WithdrawalResult<never> => ({ ok: false, failure: { code: "owner_service_unavailable", network: false } });

async function call(ownerId: string, body: Record<string, unknown>, options: { read: boolean; announce: boolean }): Promise<WithdrawalResult<Record<string, unknown>>> {
  if (!backendConfigured) return { ok: false, failure: { code: "owner_workspace_unavailable", network: false } };
  const deadline = options.read ? timeoutSignal(WITHDRAWAL_READ_TIMEOUT_MS) : null;
  try {
    const client = await getAccountBoundSupabaseClient(ownerId);
    if (!client) return { ok: false, failure: { code: "owner_workspace_unavailable", network: false } };
    const { data, error } = await client.functions.invoke("owner-control-plane", deadline ? { body, signal: deadline.signal } : { body });
    if (error) {
      const context = (error as { context?: unknown }).context;
      if (!(context instanceof Response)) return { ok: false, failure: { code: "network", network: true } };
      let code = "owner_service_unavailable";
      try {
        const parsed = await context.clone().json() as { error?: unknown };
        if (typeof parsed.error === "string") code = parsed.error;
      } catch { /* an unreadable body is "service unavailable" */ }
      if (options.announce) announceStaffMfa(code);
      return { ok: false, failure: { code, network: false } };
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) return unavailable();
    return { ok: true, value: data as Record<string, unknown> };
  } catch {
    return { ok: false, failure: { code: "network", network: true } };
  } finally {
    deadline?.clear();
  }
}

/** For the count on "Giảng viên", the strip, the home line. Silent: the caller shows nothing when this fails (no alert, no code screen). */
export async function readWithdrawalSummary(ownerId: string): Promise<WithdrawalSummary | null> {
  const result = await call(ownerId, { action: "withdrawal_summary" }, { read: true, announce: false });
  if (!result.ok || !isWithdrawalSummary(result.value)) return null;
  return { pending_cases: result.value.pending_cases, pending_items: result.value.pending_items };
}

export async function listWithdrawalCases(ownerId: string, filter: WithdrawalFilter, announce = true): Promise<WithdrawalResult<WithdrawalList>> {
  const result = await call(ownerId, { action: "list_withdrawal_cases", filter }, { read: true, announce });
  if (!result.ok) return result;
  if (!isWithdrawalList(result.value)) return unavailable();
  // A case under the other filter in this answer would be a server mistake: it is dropped rather than shown twice.
  const v = result.value;
  return { ok: true, value: { cases: v.cases.filter(c => c.status === filter), pending_cases: v.pending_cases, pending_items: v.pending_items } };
}

export type DecideInput = { caseId: string; itemId: string; decision: WithdrawalDecision; reason: string; expectedState: WithdrawalItemState; requestId: string };
export type DecideOutcome = { kind: "ok"; item: WithdrawalItem } | { kind: "changed" } | { kind: "failed"; network: boolean };

/** Answers that mean the screen is out of date: nothing was written and the screen must read again (state G).
 *  `409 withdrawal_item_changed` (PT409) and `404 withdrawal_item_not_found` (the item is no longer in that case). */
const STALE_CODES = new Set(["withdrawal_item_changed", "withdrawal_item_not_found"]);

/** One decision. The server answers `{ item, changed, snapshotSynced? }`; only `item` is used. `400 invalid_withdrawal_request`,
 *  `400 withdrawal_decision_not_allowed`, `403 owner_access_required` and 503 are state E (nothing written, try again). */
export async function decideWithdrawalItem(ownerId: string, input: DecideInput): Promise<DecideOutcome> {
  const result = await call(ownerId, {
    action: "decide_withdrawal_item", case_id: input.caseId, item_id: input.itemId, decision: input.decision,
    reason: input.reason.trim(), expected_state: input.expectedState, request_id: input.requestId,
  }, { read: false, announce: true });
  if (!result.ok) return STALE_CODES.has(result.failure.code) ? { kind: "changed" } : { kind: "failed", network: result.failure.network };
  const item = result.value.item;
  return isWithdrawalItem(item) && item.item_id === input.itemId ? { kind: "ok", item } : { kind: "failed", network: false };
}

export type TeacherName = { label: string | null; active: boolean };

/** Names and the active flag come from the existing roster read (the queue contract carries ids only). Silent: an empty map on failure. */
export async function readTeacherNames(ownerId: string): Promise<Map<string, TeacherName>> {
  const names = new Map<string, TeacherName>();
  const result = await call(ownerId, { action: "teacher_roster" }, { read: true, announce: false });
  if (!result.ok || !Array.isArray(result.value.teachers)) return names;
  for (const t of result.value.teachers as Record<string, unknown>[]) {
    if (!t || typeof t.user_id !== "string") continue;
    names.set(t.user_id, { label: typeof t.label === "string" && t.label ? t.label : null, active: t.role_active === true });
  }
  return names;
}

export type LessonPreview = { kind: "video_lesson" | "course_group" | "reading_unit" | "screen_text"; title: string; payload: Record<string, unknown> };

/** "Xem trước": the lesson as learners see it, through the content hub's existing read (latest version). */
export async function readLessonPreview(ownerId: string, itemId: string): Promise<LessonPreview | null> {
  const result = await call(ownerId, { action: "read_content", itemId }, { read: true, announce: true });
  if (!result.ok) return null;
  const v = result.value.version as Record<string, unknown> | undefined;
  if (!v || typeof v !== "object" || typeof v.title !== "string" || !v.payload || typeof v.payload !== "object") return null;
  const kind = v.kind;
  if (kind !== "video_lesson" && kind !== "course_group" && kind !== "reading_unit" && kind !== "screen_text") return null;
  if (kind === "reading_unit") {
    const p = v.payload as Record<string, unknown>;
    if (!Array.isArray(p.steps) || !Array.isArray(p.media)) return null;
  }
  return { kind, title: v.title, payload: v.payload as Record<string, unknown> };
}
