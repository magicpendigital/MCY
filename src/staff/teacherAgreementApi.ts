import { backendConfigured, getAccountBoundSupabaseClient, getSupabaseClient } from "../backend/supabase";
import {
  isTeacherAgreementList, isTeacherAgreementState,
  type TeacherAgreementListRow, type TeacherAgreementSource, type TeacherAgreementState,
} from "../../supabase/functions/_shared/teacherMediaAgreementContract";
import { announceStaffMfa } from "./staffMfa";

// Teacher media agreement (plan plans/active/2026-12-20-teacher-media-agreement.md, section 14; screens approved by the Owner on the
// design canvas boards TM1-TM7). The four Edge actions of `teacher-control-plane`. Every answer is checked against the shared contract
// before the screens use it; a shape that does not match is treated as "service unavailable", never guessed.

export type { TeacherAgreementState, TeacherAgreementListRow, TeacherAgreementSource };

/** `network`: no answer arrived at all (offline, aborted); the caller cannot tell whether the server wrote anything. */
export type AgreementFailure = { code: string; network: boolean };
export type AgreementResult<T> = { ok: true; value: T } | { ok: false; failure: AgreementFailure };

async function call(body: Record<string, unknown>, accountId?: string): Promise<AgreementResult<Record<string, unknown>>> {
  if (!backendConfigured) return { ok: false, failure: { code: "teacher_workspace_unavailable", network: false } };
  try {
    const client = accountId ? await getAccountBoundSupabaseClient(accountId) : await getSupabaseClient();
    if (!client) return { ok: false, failure: { code: "teacher_workspace_unavailable", network: false } };
    const { data, error } = await client.functions.invoke("teacher-control-plane", { body });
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
  }
}

const unavailable = (): AgreementResult<never> => ({ ok: false, failure: { code: "teacher_service_unavailable", network: false } });

export async function getAgreementStatus(): Promise<AgreementResult<TeacherAgreementState>> {
  const result = await call({ action: "get_agreement_status" });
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
