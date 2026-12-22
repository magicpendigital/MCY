// The Owner's review queue after a teacher withdraws media agreement part A (Owner Q4; boards TM8-TM11 approved 21/12/2026; plan
// plans/active/2026-12-20-teacher-media-agreement.md sections 16-17). Shapes and codes: teacherWithdrawalQueueContract.ts.
// Nothing is hidden automatically: the withdrawal opens a case in the database (private.mcy_teacher_agreement_after_withdraw_a); the
// Owner decides each item here with a reason. The database re-checks every actor (Owner only for the queue; teacher, invitee or a
// former teacher holding agreement rows for the teacher list); the actor comes from the verified token, never the body. Both planes
// call these handlers after their B10 MFA gate. decide_withdrawal_item is not a guarded write (it hides or keeps; it never publishes
// a teacher's content), so the media-agreement guard leaves it alone (mediaAgreementTarget answers null).

import { republishSnapshot } from "./contentPublication.ts";
import { agreementEmailHash, type TeacherAgreementContext } from "./teacherMediaAgreement.ts";
import {
  isWithdrawalCaseList, isWithdrawalDecideAnswer, isWithdrawalItemId, isWithdrawalReason, isWithdrawalSummary, isWithdrawalTeacherList,
  WITHDRAWAL_CASE_STATUSES, WITHDRAWAL_DECISIONS, WITHDRAWAL_ERRORS, WITHDRAWAL_ITEM_STATES, WITHDRAWAL_OWNER_ACTIONS,
  WITHDRAWAL_TEACHER_ACTIONS,
} from "./teacherWithdrawalQueueContract.ts";

type RpcError = { code?: string; message?: string } | null;
type QueueServer = { rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: RpcError }> };
type Snapshotable = Parameters<typeof republishSnapshot>[0];
export type QueueReply = { status: number; body: Record<string, unknown> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const reply = (status: number, error: string): QueueReply => ({ status, body: { error } });
const invalid = () => reply(400, WITHDRAWAL_ERRORS.invalid);
const oneOf = (list: readonly string[], v: unknown): v is string => typeof v === "string" && list.indexOf(v) >= 0;

/** Database refusal to a stable code; other messages are never echoed. */
export function withdrawalQueueFailure(error: RpcError, unavailable: string): QueueReply {
  const code = error?.code, message = error?.message ?? "";
  if (code === "42501") return reply(403, WITHDRAWAL_ERRORS.ownerOnly);
  if (code === "22023") return reply(400, message === WITHDRAWAL_ERRORS.notAllowed ? WITHDRAWAL_ERRORS.notAllowed : WITHDRAWAL_ERRORS.invalid);
  if (code === "PT404") return reply(404, WITHDRAWAL_ERRORS.notFound);
  if (code === "PT409" && message === WITHDRAWAL_ERRORS.changed) return reply(409, WITHDRAWAL_ERRORS.changed);
  return reply(503, unavailable);
}

/**
 * owner-control-plane: list_withdrawal_cases {filter}, withdrawal_summary {}, decide_withdrawal_item {case_id, item_id, decision,
 * reason, expected_state, request_id}. Null when the action is not one of them.
 */
export async function handleWithdrawalQueueOwner(payload: Record<string, unknown>, actorId: string, server: QueueServer): Promise<QueueReply | null> {
  const action = payload.action;
  if (!oneOf(WITHDRAWAL_OWNER_ACTIONS, action)) return null;
  const unavailable = "owner_service_unavailable";

  if (action === "withdrawal_summary") {
    const { data, error } = await server.rpc("mcy_teacher_agreement_withdrawal_summary", { p_actor_id: actorId });
    if (error) return withdrawalQueueFailure(error, unavailable);
    return isWithdrawalSummary(data) ? { status: 200, body: data } : reply(503, unavailable);
  }

  if (action === "list_withdrawal_cases") {
    if (!oneOf(WITHDRAWAL_CASE_STATUSES, payload.filter)) return invalid();
    const { data, error } = await server.rpc("mcy_teacher_agreement_withdrawal_list", { p_actor_id: actorId, p_filter: payload.filter });
    if (error) return withdrawalQueueFailure(error, unavailable);
    if (!isWithdrawalCaseList(data) || data.cases.some(c => c.status !== payload.filter)) return reply(503, unavailable);
    return { status: 200, body: data };
  }

  // decide_withdrawal_item
  const { case_id: caseId, item_id: itemId, decision, reason, expected_state: expected, request_id: requestId } = payload;
  if (typeof caseId !== "string" || !UUID.test(caseId) || !isWithdrawalItemId(itemId) || !oneOf(WITHDRAWAL_DECISIONS, decision)
    || !isWithdrawalReason(reason) || !oneOf(WITHDRAWAL_ITEM_STATES, expected) || typeof requestId !== "string" || !UUID.test(requestId)) {
    return invalid();
  }
  const { data, error } = await server.rpc("mcy_teacher_agreement_withdrawal_decide", {
    p_actor_id: actorId,
    p_case_id: caseId.toLowerCase(),
    p_item_id: itemId,
    p_decision: decision,
    p_reason: reason,
    p_expected_state: expected,
    p_request_id: requestId.toLowerCase(),
  });
  if (error) return withdrawalQueueFailure(error, unavailable);
  if (!isWithdrawalDecideAnswer(data) || data.item.item_id !== itemId) return reply(503, unavailable);
  const body: Record<string, unknown> = { item: data.item, changed: data.changed };
  // A removal changed what learners see: rebuild the public snapshot (best effort; the decision itself is already committed).
  if (data.hidden > 0) {
    const synced = await republishSnapshot(server as unknown as Snapshotable, "mcy_content_snapshot", actorId);
    if (synced !== undefined) body.snapshotSynced = synced;
  }
  return { status: 200, body };
}

/** teacher-control-plane: list_my_withdrawal_items {} -> {items} (state only, never the Owner's reason). Null for other actions. */
export async function handleWithdrawalQueueTeacher(action: string, context: TeacherAgreementContext): Promise<QueueReply | null> {
  if (!oneOf(WITHDRAWAL_TEACHER_ACTIONS, action)) return null;
  const unavailable = "teacher_service_unavailable";
  const hash = await agreementEmailHash(context);
  if (hash !== null && typeof hash === "object") return hash;
  const { data, error } = await context.rpc("mcy_teacher_agreement_withdrawal_mine", { p_actor_id: context.actorId, p_email_hash: hash });
  if (error) return error.code === "42501" ? reply(403, WITHDRAWAL_ERRORS.workspaceOnly) : reply(503, unavailable);
  return isWithdrawalTeacherList(data) ? { status: 200, body: { items: data.items } } : reply(503, unavailable);
}
