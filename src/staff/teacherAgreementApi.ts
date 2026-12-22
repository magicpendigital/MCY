import { backendConfigured, getAccountBoundSupabaseClient, getSupabaseClient } from "../backend/supabase";
import {
  isTeacherAgreementList, isTeacherAgreementState,
  type TeacherAgreementListRow, type TeacherAgreementSource, type TeacherAgreementState,
} from "../../supabase/functions/_shared/teacherMediaAgreementContract";
import { timeoutSignal } from "../compat";
import { announceStaffMfa, isStaffMfaCode } from "./staffMfa";

// Teacher media agreement (plan plans/active/2026-12-20-teacher-media-agreement.md, section 14; screens approved by the Owner on the
// design canvas boards TM1-TM7). The four Edge actions of `teacher-control-plane`. Every answer is checked against the shared contract
// before the screens use it; a shape that does not match is treated as "service unavailable", never guessed.

export type { TeacherAgreementState, TeacherAgreementListRow, TeacherAgreementSource };

/** `network`: no answer arrived at all (offline, aborted); the caller cannot tell whether the server wrote anything. */
export type AgreementFailure = { code: string; network: boolean };
export type AgreementResult<T> = { ok: true; value: T } | { ok: false; failure: AgreementFailure };

async function call(body: Record<string, unknown>, accountId?: string, timeoutMs?: number): Promise<AgreementResult<Record<string, unknown>>> {
  if (!backendConfigured) return { ok: false, failure: { code: "teacher_workspace_unavailable", network: false } };
  // Reads carry a deadline so a page never waits for ever (iOS 15: the compat helper from src/compat, never the native timeout shortcut). Writes carry none: a write that
  // was sent may already be recorded, and the same request id is what makes sending it again safe.
  const deadline = timeoutMs ? timeoutSignal(timeoutMs) : null;
  try {
    const client = accountId ? await getAccountBoundSupabaseClient(accountId) : await getSupabaseClient();
    if (!client) return { ok: false, failure: { code: "teacher_workspace_unavailable", network: false } };
    const { data, error } = await client.functions.invoke("teacher-control-plane", deadline ? { body, signal: deadline.signal } : { body });
    if (error) {
      const context = (error as { context?: unknown }).context;
      if (!(context instanceof Response)) return { ok: false, failure: { code: "teacher_service_unavailable", network: true } };
      let code = "teacher_service_unavailable";
      try {
        const parsed = await context.clone().json() as { error?: unknown };
        if (typeof parsed.error === "string") code = parsed.error;
      } catch { /* an unreadable body is "service unavailable" */ }
      announceStaffMfa(code);
      return { ok: false, failure: { code, network: false } };
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) return { ok: false, failure: { code: "teacher_service_unavailable", network: false } };
    return { ok: true, value: data as Record<string, unknown> };
  } catch {
    return { ok: false, failure: { code: "teacher_service_unavailable", network: true } };
  } finally {
    deadline?.clear();
  }
}

/** The status read gives up after this long (the abort cuts the request; the race below also covers a hang before the request starts). */
export const AGREEMENT_STATUS_TIMEOUT_MS = 8000;

function withDeadline<T>(work: Promise<T>, ms: number, onTimeout: T): Promise<T> {
  return new Promise<T>(resolve => {
    const timer = setTimeout(() => resolve(onTimeout), ms);
    work.then(value => { clearTimeout(timer); resolve(value); }, () => { clearTimeout(timer); resolve(onTimeout); });
  });
}

const unavailable = (): AgreementResult<never> => ({ ok: false, failure: { code: "teacher_service_unavailable", network: false } });

export async function getAgreementStatus(): Promise<AgreementResult<TeacherAgreementState>> {
  const result = await withDeadline(call({ action: "get_agreement_status" }, undefined, AGREEMENT_STATUS_TIMEOUT_MS), AGREEMENT_STATUS_TIMEOUT_MS + 500,
    { ok: false, failure: { code: "teacher_service_unavailable", network: true } } as AgreementResult<Record<string, unknown>>);
  if (!result.ok) return result;
  return isTeacherAgreementState(result.value.agreement) ? { ok: true, value: result.value.agreement } : unavailable();
}

export async function recordAgreement(input: { versionId: string; partB: boolean; source: TeacherAgreementSource; requestId: string }): Promise<AgreementResult<{ changed: boolean; agreement: TeacherAgreementState }>> {
  const result = await call({ action: "record_agreement", version_id: input.versionId, part_a: true, part_b: input.partB, source: input.source, request_id: input.requestId });
  if (!result.ok) return result;
  return typeof result.value.changed === "boolean" && isTeacherAgreementState(result.value.agreement)
    ? { ok: true, value: { changed: result.value.changed, agreement: result.value.agreement } } : unavailable();
}

export async function withdrawAgreement(input: { versionId: string; part: "a" | "b"; source: TeacherAgreementSource; requestId: string }): Promise<AgreementResult<{ changed: boolean; agreement: TeacherAgreementState }>> {
  const result = await call({ action: "withdraw_agreement", version_id: input.versionId, part: input.part, source: input.source, request_id: input.requestId });
  if (!result.ok) return result;
  return typeof result.value.changed === "boolean" && isTeacherAgreementState(result.value.agreement)
    ? { ok: true, value: { changed: result.value.changed, agreement: result.value.agreement } } : unavailable();
}

export type AgreementList = { current_version: string; current_text_hash: string; required: boolean; teachers: TeacherAgreementListRow[] };

/** Owner only. Rows carry ids, flags, version and time; the roster supplies the names. */
export async function listAgreementStatus(ownerId: string): Promise<AgreementResult<AgreementList>> {
  const result = await call({ action: "list_agreement_status" }, ownerId);
  if (!result.ok) return result;
  return isTeacherAgreementList(result.value.agreements) ? { ok: true, value: result.value.agreements } : unavailable();
}

/**
 * A failed status read that is NOT a reason to warn the teacher: a server that does not know the action yet (the switch is off or the Edge is older),
 * no workspace access (the workspace says so itself), no backend, or the second-step gate (it asks for its own code). Anything else (no network, a
 * timeout, 503, an unreadable answer) leaves "is part A held?" unknown, and the page says so instead of opening as if nothing happened.
 */
export const agreementReadIsQuiet = (failure: AgreementFailure): boolean =>
  failure.code === "unsupported_action" || failure.code === "workspace_access_required" || failure.code === "teacher_workspace_unavailable" || isStaffMfaCode(failure.code);

// TM10 (Owner approved 21/12/2026): after part A is withdrawn the teacher sees, per lesson, what the Owner decided; never the reason.
export type WithdrawalItem = { item_id: string; kind: "lesson" | "live_class" | "proposal"; title: string; state: "waiting" | "removed" | "kept" };
const ITEM_KINDS = ["lesson", "live_class", "proposal"];
const ITEM_STATES = ["waiting", "removed", "kept"];
const isWithdrawalItem = (x: unknown): x is WithdrawalItem => {
  if (!x || typeof x !== "object") return false;
  const item = x as Record<string, unknown>;
  return typeof item.item_id === "string" && typeof item.title === "string" && typeof item.kind === "string" && ITEM_KINDS.indexOf(item.kind) !== -1
    && typeof item.state === "string" && ITEM_STATES.indexOf(item.state) !== -1;
};

/** The teacher's own items under review after withdrawing part A. A shape that does not match is "unavailable" (the page then stays quiet). */
export async function listMyWithdrawalItems(): Promise<AgreementResult<WithdrawalItem[]>> {
  const result = await withDeadline(call({ action: "list_my_withdrawal_items" }, undefined, AGREEMENT_STATUS_TIMEOUT_MS), AGREEMENT_STATUS_TIMEOUT_MS + 500,
    { ok: false, failure: { code: "teacher_service_unavailable", network: true } } as AgreementResult<Record<string, unknown>>);
  if (!result.ok) return result;
  const items = result.value.items;
  return Array.isArray(items) && items.every(isWithdrawalItem) ? { ok: true, value: items as WithdrawalItem[] } : unavailable();
}

/**
 * The server guard (plan section 14) refuses a name/likeness/voice write with `409 media_agreement_required` when part A is not held. Every
 * writer announces it here so the teacher page re-reads the agreement and switches to read-only, as the staff second-step gate does.
 */
export const AGREEMENT_REQUIRED_EVENT = "mcy:media-agreement-required";
export const AGREEMENT_REQUIRED_CODE = "media_agreement_required";
export function announceAgreementRequired(code: string): void {
  if (code !== AGREEMENT_REQUIRED_CODE || typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(AGREEMENT_REQUIRED_EVENT, { detail: { code } }));
}

/** Part A held for the current text: what lifts the read-only mode. */
export const holdsPartA = (state: TeacherAgreementState | null): boolean => !!state && (state.status === "agreed_a" || state.status === "agreed_a_b");
/** The first screen asks when the server says the agreement is required and part A is not held for the current text. */
export const mustAsk = (state: TeacherAgreementState | null): boolean => !!state && state.required && !holdsPartA(state);

/** dd/mm/yyyy in the teacher's own time zone. */
export function agreementDate(iso: string | null): string {
  if (!iso) return "";
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return "";
  const d = new Date(time);
  const two = (n: number) => (n < 10 ? "0" : "") + n;
  return two(d.getDate()) + "/" + two(d.getMonth() + 1) + "/" + d.getFullYear();
}
