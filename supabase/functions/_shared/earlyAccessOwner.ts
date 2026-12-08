// Early access programme, Owner side: owner-control-plane actions `early_access_*` (payload {action, ...camelCase fields}).
// The actor always comes from the verified JWT (owner-control-plane already requires a confirmed email and the staging URL);
// every RPC re-checks the live Owner role (private.mcy_live_require_owner), the revision and the state in SQL. Inputs are checked
// for shape and type before any RPC; unknown keys are refused; only named error codes leave the Edge.
import {
  EARLY_ACCESS_FEATURES, EARLY_ACCESS_LIMITS, EARLY_ACCESS_REMOVE_REASONS, EARLY_ACCESS_UUID, earlyAccessFailure,
  type EarlyAccessResult, type EarlyAccessServer,
} from "./earlyAccessContract.ts";
import { readContactCopy } from "./ownerContactCopy.ts";

class Invalid extends Error {}
const fail = (): never => { throw new Invalid(); };
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$/;

const id = (v: unknown): string => typeof v === "string" && EARLY_ACCESS_UUID.test(v) ? v.toLowerCase() : fail();
const int = (v: unknown, min: number, max: number): number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : fail();
const revision = (v: unknown) => int(v, 0, 2147483647);
const time = (v: unknown): string => typeof v === "string" && TIME.test(v) && !Number.isNaN(Date.parse(v)) ? v : fail();
const title = (v: unknown): string => typeof v === "string" && v === v.trim() && v.length >= 1 && v.length <= EARLY_ACCESS_LIMITS.titleMax
  && !/[\u0000-\u001f\u007f]/.test(v) ? v : fail();
const consentVersion = (v: unknown): string => typeof v === "string" && EARLY_ACCESS_LIMITS.consentVersionPattern.test(v) ? v : fail();
const status = (v: unknown): "draft" | "open" => v === "draft" || v === "open" ? v : fail();
function pick<T extends string>(v: unknown, list: readonly T[]): T {
  return typeof v === "string" && (list as readonly string[]).includes(v) ? v as T : fail();
}

// `read`, when present, is the strict reader of the RPC answer: anything it refuses becomes 503, never a partial answer.
type Operation = {
  keys: string[]; optional?: string[]; rpc: string; args(p: Record<string, unknown>): Record<string, unknown>;
  read?(data: unknown, args: Record<string, unknown>): Record<string, unknown> | null;
};

const operations: Record<string, Operation> = {
  early_access_list: { keys: [], rpc: "mcy_program_owner_list", args: () => ({}) },
  early_access_get: {
    keys: ["programId"], optional: ["auditLimit"], rpc: "mcy_program_owner_get",
    args: p => ({ p_program_id: id(p.programId), p_audit_limit: p.auditLimit === undefined ? null : int(p.auditLimit, 1, EARLY_ACCESS_LIMITS.auditLimitMax) }),
  },
  early_access_create: {
    keys: ["key", "title", "featureKey", "capacity", "opensAt", "closesAt", "status", "consentTextVersion"],
    rpc: "mcy_program_create",
    args: p => ({
      p_key: typeof p.key === "string" && EARLY_ACCESS_LIMITS.keyPattern.test(p.key) ? p.key : fail(),
      p_title: title(p.title), p_feature_key: pick(p.featureKey, EARLY_ACCESS_FEATURES),
      p_capacity: int(p.capacity, EARLY_ACCESS_LIMITS.capacityMin, EARLY_ACCESS_LIMITS.capacityMax),
      p_opens_at: time(p.opensAt), p_closes_at: time(p.closesAt), p_status: status(p.status),
      p_consent_text_version: consentVersion(p.consentTextVersion),
    }),
  },
  early_access_update: {
    keys: ["programId", "expectedRevision", "title", "opensAt", "closesAt", "status", "consentTextVersion"],
    rpc: "mcy_program_update",
    args: p => ({
      p_program_id: id(p.programId), p_expected_revision: revision(p.expectedRevision), p_title: title(p.title),
      p_opens_at: time(p.opensAt), p_closes_at: time(p.closesAt), p_status: status(p.status),
      p_consent_text_version: consentVersion(p.consentTextVersion),
    }),
  },
  early_access_add_capacity: {
    keys: ["programId", "expectedRevision", "delta"], rpc: "mcy_program_add_capacity",
    args: p => {
      const delta = int(p.delta, -EARLY_ACCESS_LIMITS.capacityDeltaMax, EARLY_ACCESS_LIMITS.capacityDeltaMax);
      if (delta === 0) fail();
      return { p_program_id: id(p.programId), p_expected_revision: revision(p.expectedRevision), p_delta: delta };
    },
  },
  early_access_close: {
    keys: ["programId", "expectedRevision"], rpc: "mcy_program_close",
    args: p => ({ p_program_id: id(p.programId), p_expected_revision: revision(p.expectedRevision) }),
  },
  early_access_reopen: {
    keys: ["programId", "expectedRevision"], rpc: "mcy_program_reopen",
    args: p => ({ p_program_id: id(p.programId), p_expected_revision: revision(p.expectedRevision) }),
  },
  early_access_remove_member: {
    keys: ["memberId", "reason", "blockReenroll"], rpc: "mcy_program_remove_member",
    args: p => ({ p_member_id: id(p.memberId), p_reason: pick(p.reason, EARLY_ACCESS_REMOVE_REASONS),
      p_block: typeof p.blockReenroll === "boolean" ? p.blockReenroll : fail() }),
  },
  early_access_drop_from_waitlist: {
    keys: ["memberId"], rpc: "mcy_program_drop_from_waitlist", args: p => ({ p_member_id: id(p.memberId) }),
  },
  early_access_admit_from_waitlist: {
    keys: ["programId", "expectedRevision"], rpc: "mcy_program_admit_from_waitlist",
    args: p => ({ p_program_id: id(p.programId), p_expected_revision: revision(p.expectedRevision) }),
  },
  // "Chép email": the email of one member who allows contact; the database writes the audit row in the same transaction.
  early_access_copy_contact: {
    keys: ["memberId"], rpc: "mcy_owner_copy_member_contact", args: p => ({ p_member_id: id(p.memberId) }),
    read: (data, args) => readContactCopy(data, "program_member", args.p_member_id as string),
  },
};

const invalid: EarlyAccessResult = { status: 400, body: { error: "invalid_request" } };
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** owner-control-plane: returns null for any action that is not `early_access_*`, so the next handler runs. */
export async function handleEarlyAccessOwner(payload: Record<string, unknown>, actor: string, server: EarlyAccessServer): Promise<EarlyAccessResult | null> {
  const action = payload.action;
  if (typeof action !== "string" || !Object.prototype.hasOwnProperty.call(operations, action)) return null;
  const operation = operations[action];
  const allowed = [...operation.keys, ...(operation.optional ?? [])];
  const present = Object.keys(payload).filter(key => key !== "action");
  if (present.some(key => !allowed.includes(key)) || operation.keys.some(key => !present.includes(key))) return invalid;
  let args: Record<string, unknown>;
  try {
    args = operation.args(payload);
  } catch (error) {
    if (error instanceof Invalid) return invalid;
    throw error;
  }
  const { data, error } = await server.rpc(operation.rpc, { p_actor: actor, ...args });
  if (error) return earlyAccessFailure(error, "early_access_unavailable");
  if (operation.read) {
    const body = operation.read(data, args);
    return body ? { status: 200, body } : earlyAccessFailure(null, "early_access_unavailable");
  }
  return plain(data) ? { status: 200, body: data } : earlyAccessFailure(null, "early_access_unavailable");
}
