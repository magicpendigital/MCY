// B10 staff MFA (plan plans/active/2026-12-19-staff-mfa.md, Owner approved 19/12/2026): the one aal2 gate for every staff Edge
// entry point (owner-control-plane, teacher-control-plane, teacher-collaboration), called right after `auth.getUser(token)` succeeded
// and the body was read, before any action is dispatched. A new staff Edge function must call `requireStaffAal2` the same way.
//
// - Where the level comes from: the claims of the SAME access token the Auth server has just accepted in `getUser(token)` (signature,
//   expiry and session checked there). Nothing a client sends in the body or a header other than that token is read. The token's
//   `sub` must equal the verified user id, or the session counts as not verified (fail closed).
// - Switches, per role, from the function's own server environment only: MCY_STAFF_MFA_OWNER_REQUIRED, MCY_STAFF_MFA_TEACHER_REQUIRED.
//   Unset or "false": off (deployed behaviour unchanged, no extra RPC). "true": on. Any other value, the empty string included, is
//   malformed and counts as on (fail closed). The value is never logged or returned.
// - With a role switch on, a staff session needs aal "aal2" and a token issued at or after the user's revoke_before (moved by an
//   Owner reset). Otherwise 403 `mfa_required` (a verified authenticator exists) or `mfa_enrollment_required` (none yet).
// - No staff role (learner, guest, invite not yet accepted): unchanged; each action's own RPC keeps refusing as before.
// - The policy read failing or answering an unexpected shape: 503, never a pass.

export const STAFF_MFA_OWNER_FLAG = "MCY_STAFF_MFA_OWNER_REQUIRED";
export const STAFF_MFA_TEACHER_FLAG = "MCY_STAFF_MFA_TEACHER_REQUIRED";
export const STAFF_MFA_RESET_REASONS = ["lost_device", "changed_device", "suspected_compromise"] as const;
export type StaffMfaResetReason = typeof STAFF_MFA_RESET_REASONS[number];
export type StaffRole = "owner" | "teacher";
export type StaffMfaEnv = (name: string) => string | undefined;

type RpcResult = { data: unknown; error: { code?: string; message?: string } | null };
export type StaffMfaFactor = { id?: string | null; factor_type?: string | null; status?: string | null; created_at?: string | null };
/** The verified user as `auth.getUser` returns it; `factors` lists the user's MFA factors (verified and unverified). */
export type StaffMfaIdentity = { id?: string | null; factors?: StaffMfaFactor[] | null };
export type StaffMfaAdmin = {
  listFactors(params: { userId: string }): PromiseLike<{ data: { factors?: StaffMfaFactor[] | null } | null; error: unknown | null }>;
  deleteFactor(params: { id: string; userId: string }): PromiseLike<{ data: unknown; error: unknown | null }>;
};
export type StaffMfaServer = {
  rpc(name: string, args: Record<string, unknown>): PromiseLike<RpcResult>;
  /** The service-role Auth admin API (Edge only; the key never reaches a client). Optional so older test adapters keep working. */
  auth?: { admin?: { mfa?: StaffMfaAdmin } };
};
export type StaffMfaAnswer = { status: number; body: Record<string, unknown> };
export type StaffMfaContext = { token: string; identity: StaffMfaIdentity & { id: string }; env: StaffMfaEnv; server: StaffMfaServer };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const unavailable: StaffMfaAnswer = { status: 503, body: { error: "staff_mfa_unavailable" } };

/** Whether MFA is required for a role. Unset or "false" is off; "true" is on; anything else is malformed and counts as on. */
export function staffMfaRequired(env: StaffMfaEnv, role: StaffRole): boolean {
  const raw = env(role === "owner" ? STAFF_MFA_OWNER_FLAG : STAFF_MFA_TEACHER_FLAG);
  if (raw === undefined || raw === "false") return false;
  return true;
}

export function staffMfaAnyRequired(env: StaffMfaEnv): boolean {
  return staffMfaRequired(env, "owner") || staffMfaRequired(env, "teacher");
}

/** Verified TOTP factors of the user, as `getUser` listed them. */
export function verifiedFactorCount(identity: StaffMfaIdentity): number {
  const factors = Array.isArray(identity.factors) ? identity.factors : [];
  return factors.filter(factor => factor && factor.status === "verified" && factor.factor_type === "totp").length;
}

function decodeSegment(segment: string): unknown {
  if (!/^[A-Za-z0-9_-]+$/.test(segment) || segment.length > 8192) return null;
  const base64 = segment.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((segment.length + 3) % 4);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

/**
 * The assurance level and issue time of an access token the Auth server has ALREADY accepted for `userId`. Call it only after
 * `getUser(token)` succeeded: this reads, it does not verify. Null when the token is not a JWT, does not belong to `userId`,
 * or carries no usable claims; callers treat null as "not aal2".
 */
export function readVerifiedClaims(token: string, userId: string): { aal: string | null; iat: number | null } | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = decodeSegment(parts[1]);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
    const claims = payload as Record<string, unknown>;
    if (typeof claims.sub !== "string" || claims.sub !== userId) return null;
    return {
      aal: typeof claims.aal === "string" ? claims.aal : null,
      iat: typeof claims.iat === "number" && Number.isFinite(claims.iat) ? claims.iat : null,
    };
  } catch {
    return null;
  }
}

type Policy = { role: StaffRole | null; revokeBefore: number | null };

async function readPolicy(server: StaffMfaServer, actorId: string): Promise<Policy | null> {
  const { data, error } = await server.rpc("mcy_staff_mfa_policy", { p_actor_id: actorId });
  if (error || !data || typeof data !== "object" || Array.isArray(data)) return null;
  const record = data as Record<string, unknown>;
  const role = record.role;
  if (role !== null && role !== "owner" && role !== "teacher") return null;
  const raw = record.revoke_before;
  if (raw !== null && typeof raw !== "string") return null;
  const revokeBefore = raw === null ? null : Date.parse(raw);
  if (revokeBefore !== null && Number.isNaN(revokeBefore)) return null;
  return { role, revokeBefore };
}

function sessionIsAal2(context: StaffMfaContext, policy: Policy): boolean {
  const claims = readVerifiedClaims(context.token, context.identity.id);
  if (!claims || claims.aal !== "aal2") return false;
  if (policy.revokeBefore === null) return true;
  return claims.iat !== null && claims.iat * 1000 >= policy.revokeBefore;
}

function refusal(identity: StaffMfaIdentity): StaffMfaAnswer {
  return { status: 403, body: { error: verifiedFactorCount(identity) > 0 ? "mfa_required" : "mfa_enrollment_required" } };
}

/** The gate. Null = go on with the action; an answer = return it as is. */
export async function requireStaffAal2(context: StaffMfaContext): Promise<StaffMfaAnswer | null> {
  if (!staffMfaAnyRequired(context.env)) return null;
  const policy = await readPolicy(context.server, context.identity.id);
  if (!policy) return unavailable;
  if (policy.role === null || !staffMfaRequired(context.env, policy.role)) return null;
  return sessionIsAal2(context, policy) ? null : refusal(context.identity);
}

/**
 * `staff_mfa_status`: allowed at aal1. Role, whether MFA is required now, the verified factor count, the token's level and whether an
 * Owner reset ever happened for this account (`reset`, so the screen can say "Owner đã đặt lại…"); no secret, no factor id.
 */
export async function staffMfaStatus(context: StaffMfaContext): Promise<StaffMfaAnswer> {
  const claims = readVerifiedClaims(context.token, context.identity.id);
  const base = { enrolled: verifiedFactorCount(context.identity), aal: claims?.aal === "aal2" ? "aal2" : "aal1" };
  // Both switches off: answer without the policy RPC, so the screen works before the migration is applied.
  if (!staffMfaAnyRequired(context.env)) return { status: 200, body: { mfa: { ...base, role: null, required: false, verified: base.aal === "aal2", reset: false } } };
  const policy = await readPolicy(context.server, context.identity.id);
  if (!policy) return unavailable;
  const required = policy.role !== null && staffMfaRequired(context.env, policy.role);
  return { status: 200, body: { mfa: { ...base, role: policy.role, required, verified: sessionIsAal2(context, policy), reset: policy.revokeBefore !== null } } };
}

function resetFailure(error: { code?: string; message?: string }): StaffMfaAnswer {
  if (error.code === "42501") return { status: 403, body: { error: "owner_access_required" } };
  if (error.code === "22023") return { status: 400, body: { error: "invalid_request" } };
  if (error.code === "PT409") {
    const known = ["staff_mfa_self_reset", "staff_mfa_target_not_staff", "staff_mfa_reset_in_progress", "staff_mfa_reset_not_open"];
    if (error.message === "staff_mfa_reset_limit") return { status: 429, body: { error: "staff_mfa_reset_limit" } };
    return { status: 409, body: { error: known.includes(error.message ?? "") ? error.message as string : "staff_mfa_conflict" } };
  }
  return unavailable;
}

/** How far before the reset's start (database clock) a factor still counts as "enrolled during the reset": Auth and database clocks
 * may differ slightly. Any factor that existed when the first list ran was deleted by an ok reset, so the margin can only catch more. */
const SWEEP_SKEW_MS = 60_000;

/**
 * `staff_mfa_reset` (Owner only): removes every authenticator of another staff member so they set up again at next sign-in. Always
 * needs an aal2 Owner session issued after the Owner's own revoke_before, whatever the switches say (stricter than the plan's "if the
 * Owner has a device"). Two phases around the Auth admin call, each audited in SQL: begin (checks, log row, revoke_before, sessions
 * ended) → list + delete factors → finish (completed / failed; revoke_before and sessions again) → list once more and delete any
 * factor created since the start (someone holding the password signed in at aal1 and enrolled during the delete-to-finish window,
 * round-2 finding 1), then repeat the identical finish so the sessions that factor opened end too. What this cannot stop: after the
 * reset, whoever holds the password or the mailbox may sign in and enrol first; the Owner steps say so (open item).
 */
export async function staffMfaReset(context: StaffMfaContext, payload: Record<string, unknown>): Promise<StaffMfaAnswer> {
  const targetId = payload.target_id;
  const reason = payload.reason;
  if (typeof targetId !== "string" || !UUID.test(targetId) || typeof reason !== "string"
    || !(STAFF_MFA_RESET_REASONS as readonly string[]).includes(reason)) {
    return { status: 400, body: { error: "invalid_request" } };
  }
  if (targetId.toLowerCase() === context.identity.id.toLowerCase()) return { status: 409, body: { error: "staff_mfa_self_reset" } };
  const policy = await readPolicy(context.server, context.identity.id);
  if (!policy) return unavailable;
  if (policy.role !== "owner") return { status: 403, body: { error: "owner_access_required" } };
  if (!sessionIsAal2(context, policy)) return refusal(context.identity);
  const admin = context.server.auth?.admin?.mfa;
  if (!admin) return unavailable;

  const calledAt = Date.now();
  const begun = await context.server.rpc("mcy_staff_mfa_reset_begin", { p_actor_id: context.identity.id, p_target_id: targetId, p_reason: reason });
  if (begun.error) return resetFailure(begun.error);
  const resetId = (begun.data as Record<string, unknown> | null)?.reset_id;
  if (typeof resetId !== "string") return unavailable;
  const startedRaw = (begun.data as Record<string, unknown>).created_at;
  const startedAt = typeof startedRaw === "string" && !Number.isNaN(Date.parse(startedRaw)) ? Date.parse(startedRaw) : calledAt;

  let removed = 0;
  let ok = false;
  try {
    const listed = await admin.listFactors({ userId: targetId });
    const factors = listed.error || !listed.data || !Array.isArray(listed.data.factors) ? null : listed.data.factors;
    if (factors && factors.length <= 20) {
      ok = true;
      for (const factor of factors) {
        if (typeof factor?.id !== "string") { ok = false; break; }
        const deleted = await admin.deleteFactor({ id: factor.id, userId: targetId });
        if (deleted.error) { ok = false; break; }
        removed += 1;
      }
    }
  } catch {
    ok = false;
  }
  // The finish is retried once: a lost finish leaves the row open until it is closed as "unknown" (never "failed": its devices may be
  // gone already). The factors are never deleted twice.
  let lateCount = 0; // set once the sweep after finish has run; the repeated finish records it on the audit row
  const callFinish = async (): Promise<RpcResult> => {
    const finishArgs = { p_actor_id: context.identity.id, p_reset_id: resetId, p_ok: ok, p_factors_removed: removed, p_late_factors_removed: lateCount };
    try { return await context.server.rpc("mcy_staff_mfa_reset_finish", finishArgs); }
    catch { return { data: null, error: { code: "unreachable" } }; }
  };
  let finished = await callFinish();
  if (finished.error && finished.error.code !== "PT409" && finished.error.code !== "42501" && finished.error.code !== "22023") {
    finished = await callFinish(); // a repeat of a finish that did land answers success (idempotent in SQL)
  }
  if (!ok) return { status: 503, body: { error: "staff_mfa_reset_failed" } };

  // The check after finish (ok resets only: a failed one is simply run again, which removes every authenticator).
  let late = 0;
  let checked = false;
  try {
    const again = await admin.listFactors({ userId: targetId });
    const factors = again.error || !again.data || !Array.isArray(again.data.factors) ? null : again.data.factors;
    if (factors && factors.length <= 20) {
      checked = true;
      for (const factor of factors) {
        const created = typeof factor?.created_at === "string" ? Date.parse(factor.created_at) : Number.NaN;
        if (!Number.isNaN(created) && created < startedAt - SWEEP_SKEW_MS) continue; // there before the reset began
        if (typeof factor?.id !== "string") { checked = false; break; }
        const deleted = await admin.deleteFactor({ id: factor.id, userId: targetId });
        if (deleted.error) { checked = false; break; }
        late += 1;
      }
    }
  } catch {
    checked = false;
  }
  if (late > 0) {
    lateCount = late;
    const repeated = await callFinish(); // ends the sessions the late factor opened and moves revoke_before again
    if (repeated.error) checked = false;
    else if (finished.error) finished = repeated;
  }
  if (finished.error) return { status: 503, body: { error: "staff_mfa_reset_unrecorded" } };
  if (!checked) return { status: 503, body: { error: "staff_mfa_reset_unchecked" } };
  const data = finished.data as Record<string, unknown> | null;
  return { status: 200, body: { reset: { status: "completed", finished_at: data?.finished_at ?? null, factors_removed: removed, late_factors_removed: late } } };
}

/** `staff_mfa_reset_log`: the Owner's recent resets (ids, reason code, status, times). Runs behind the gate like any Owner read. */
export async function staffMfaResetLog(context: StaffMfaContext): Promise<StaffMfaAnswer> {
  const { data, error } = await context.server.rpc("mcy_staff_mfa_reset_log", { p_actor_id: context.identity.id, p_limit: 10 });
  if (error) return error.code === "42501" ? { status: 403, body: { error: "owner_access_required" } } : unavailable;
  if (!Array.isArray(data)) return unavailable;
  return { status: 200, body: { items: data } };
}

/**
 * The staff MFA actions of a control plane. `staff_mfa_status` runs BEFORE the gate (it is how an aal1 screen learns what to ask);
 * reset and log are Owner actions and run AFTER the gate. Returns null for any other action.
 */
export async function handleStaffMfaBeforeGate(action: unknown, context: StaffMfaContext): Promise<StaffMfaAnswer | null> {
  return action === "staff_mfa_status" ? staffMfaStatus(context) : null;
}

export async function handleStaffMfaOwner(action: unknown, payload: Record<string, unknown>, context: StaffMfaContext): Promise<StaffMfaAnswer | null> {
  if (action === "staff_mfa_reset") return staffMfaReset(context, payload);
  if (action === "staff_mfa_reset_log") return staffMfaResetLog(context);
  return null;
}
