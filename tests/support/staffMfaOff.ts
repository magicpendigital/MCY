// B10 staff MFA (2026-12-19). A staff workspace now asks its control plane `staff_mfa_status` before any workspace read, and the
// Owner panel may read `staff_mfa_reset_log`. A fake control plane that does not care about MFA must answer these two reads like a
// real server with the switch OFF (required: false), and must NOT count them as workspace reads or as writes: several specs treat
// "any action other than the one I read" as a save. Specs about MFA itself live in tests/staff-mfa.spec.ts and use their own fake.
import type { Route } from "@playwright/test";

// `get_agreement_status` (teacher media agreement, 21/12) is the same kind of read: the teacher workspace asks it after the second step,
// and a server with the agreement switch OFF answers `required: false`, so the workspace opens exactly as before.
// `list_agreement_status` is the Owner roster's read of the same switch (board TM5). `list_my_withdrawal_items` (TM10) is the teacher's read of items under review after withdrawing part A; `withdrawal_summary` and `list_withdrawal_cases` (TM8/TM9) are the Owner's silent reads of the queue. Nothing waits on a server without withdrawals.
export const STAFF_MFA_READ_ACTIONS = [
  "staff_mfa_status", "staff_mfa_reset_log", "get_agreement_status", "list_agreement_status",
  "list_my_withdrawal_items", "withdrawal_summary", "list_withdrawal_cases",
] as const;

/** True for the two read-only MFA actions a staff workspace sends on its own (never a write). */
export function isStaffMfaRead(action: unknown): boolean {
  return typeof action === "string" && (STAFF_MFA_READ_ACTIONS as readonly string[]).includes(action);
}

/** The `staff_mfa_status` body of a server with the switch off: nothing required, nothing enrolled. */
export function staffMfaOffStatus(role: "owner" | "teacher" = "owner") {
  return { mfa: { enrolled: 0, aal: "aal1", role, required: false, verified: false, reset: false } };
}

/** The agreement state of a server whose `teacher_media_agreement_required` switch is OFF: nothing required, nothing agreed. */
export function agreementOffState() {
  return { status: "none", part_a: false, part_b: false, agreed_version: null, current_version: "teacher-media-0.1",
    current_text_hash: "b6b1331f07432234cc115fbfeb38d93149b55288f6f0ad5ee4600d4111cc02d7", required: false, last_event_at: null };
}

/** Body (status 200) for an MFA read, as a server with the switch off would answer it; null when the action is not an MFA read. */
export function staffMfaOffBody(action: unknown, role: "owner" | "teacher" = "owner"): Record<string, unknown> | null {
  if (action === "staff_mfa_status") return staffMfaOffStatus(role);
  if (action === "staff_mfa_reset_log" || action === "list_my_withdrawal_items") return { items: [] };
  if (action === "get_agreement_status") return { agreement: agreementOffState() };
  if (action === "list_agreement_status") {
    const { current_version, current_text_hash } = agreementOffState();
    return { agreements: { current_version, current_text_hash, required: false, teachers: [] } };
  }
  if (action === "withdrawal_summary") return { pending_cases: 0, pending_items: 0 };
  if (action === "list_withdrawal_cases") return { cases: [], pending_cases: 0, pending_items: 0 };
  return null;
}

/** Fulfils the route and returns true when the request is an MFA read; otherwise leaves the route alone and returns false. */
export function answerStaffMfaOff(route: Route, action: unknown, role: "owner" | "teacher" = "owner"): boolean {
  const body = staffMfaOffBody(action, role);
  if (!body) return false;
  void route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  return true;
}
