// Pure mapping of a refused teacher-collaboration call (kept apart from classApi so it needs no Supabase client to test).
// The staff MFA gate (supabase/functions/_shared/staffMfaGuard.ts) answers a staff session that is not verified yet with
// 403 `mfa_required` or `mfa_enrollment_required`. That is NOT "no classes": the account has staff access and must finish
// two-step verification first. Everything else keeps the earlier meaning.
export type Refusal = "mfa_required" | "denied" | "unavailable";

const MFA_CODES = ["mfa_required", "mfa_enrollment_required"];
const DENIED_CODES = ["collaboration_unavailable", "collaboration_access_denied", "invalid_collaboration_request", "authentication_required"];

export function classifyRefusal(status: number, code: string): Refusal {
  if (status === 403 && MFA_CODES.includes(code)) return "mfa_required";
  // A function that is switched off or not deployed, or an account outside the class cohort, simply has no classes.
  if ([401, 403, 404].includes(status) || (DENIED_CODES.includes(code) && status !== 503)) return "denied";
  return "unavailable";
}
