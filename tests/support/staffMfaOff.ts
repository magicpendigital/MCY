// B10 staff MFA (2026-12-19). A staff workspace now asks its control plane `staff_mfa_status` before any workspace read, and the
// Owner panel may read `staff_mfa_reset_log`. A fake control plane that does not care about MFA must answer these two reads like a
// real server with the switch OFF (required: false), and must NOT count them as workspace reads or as writes: several specs treat
// "any action other than the one I read" as a save. Specs about MFA itself live in tests/staff-mfa.spec.ts and use their own fake.
import type { Route } from "@playwright/test";

export const STAFF_MFA_READ_ACTIONS = ["staff_mfa_status", "staff_mfa_reset_log"] as const;

/** True for the two read-only MFA actions a staff workspace sends on its own (never a write). */
export function isStaffMfaRead(action: unknown): boolean {
  return typeof action === "string" && (STAFF_MFA_READ_ACTIONS as readonly string[]).includes(action);
}

/** The `staff_mfa_status` body of a server with the switch off: nothing required, nothing enrolled. */
export function staffMfaOffStatus(role: "owner" | "teacher" = "owner") {
  return { mfa: { enrolled: 0, aal: "aal1", role, required: false, verified: false, reset: false } };
}

/** Body (status 200) for an MFA read, as a server with the switch off would answer it; null when the action is not an MFA read. */
export function staffMfaOffBody(action: unknown, role: "owner" | "teacher" = "owner"): Record<string, unknown> | null {
  if (action === "staff_mfa_status") return staffMfaOffStatus(role);
  if (action === "staff_mfa_reset_log") return { items: [] };
  return null;
}

/** Fulfils the route and returns true when the request is an MFA read; otherwise leaves the route alone and returns false. */
export function answerStaffMfaOff(route: Route, action: unknown, role: "owner" | "teacher" = "owner"): boolean {
  const body = staffMfaOffBody(action, role);
  if (!body) return false;
  void route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  return true;
}
