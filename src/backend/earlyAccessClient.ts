// Early access programme, learner client of the Edge function `mcy-early-access` (plans/active/2026-12-08-early-access-backend-1a.md).
// No UI here and no network of its own: the caller passes `invoke` (see supabaseEarlyAccessInvoke). Every answer is parsed against
// the contract; anything else is dropped as "unavailable", never guessed. iOS 15 safe: ids come from src/compat (newId).
import { newId } from "../compat/index.ts";
import { EARLY_ACCESS_ERRORS, type EarlyAccessError } from "../../supabase/functions/_shared/earlyAccessContract.ts";

export const EARLY_ACCESS_FUNCTION = "mcy-early-access";

export type EarlyAccessMembership = {
  status: "active" | "waitlist" | "withdrawn" | "removed";
  joinedAt: string;
  admittedAt: string | null;
  endedAt: string | null;
  allowContact: boolean;
  consentVersion: string;
  waitlistPosition: number | null;
};
export type EarlyAccessProgramView = {
  id: string;
  key: string;
  title: string;
  featureKey: "chut_assistant";
  state: "upcoming" | "open" | "ended" | "closed";
  opensAt: string;
  closesAt: string;
  capacity: number;
  seatsLeft: number;
  consentTextVersion: string;
  membership: EarlyAccessMembership | null;
  /** A new join on this account will not be accepted. No reason is ever given. */
  blocked: boolean;
};
export type EarlyAccessStatus = { emailConfirmed: boolean; programs: EarlyAccessProgramView[] };
export type EarlyAccessJoinResult = {
  result: "active" | "waitlist" | "blocked" | "withdrawn" | "removed";
  repeat: boolean;
  programId: string;
  waitlistPosition: number | null;
  seatsLeft: number | null;
};
export type EarlyAccessLeaveResult = { result: "none" | "withdrawn" | "removed"; repeat: boolean; programId: string };
export type EarlyAccessContactResult = { result: "updated" | "unchanged"; programId: string; allowContact: boolean };

export type EarlyAccessAnswer<T> = { ok: true; value: T } | { ok: false; error: EarlyAccessError; status: number };
/** status 0 = no answer (offline, timeout); body is the parsed JSON body or null. */
export type EarlyAccessInvoke = (body: Record<string, unknown>) => Promise<{ status: number; body: unknown }>;

/** A join the caller keeps until it has an answer, so a retry sends the same requestId (the server answers a repeat unchanged). */
export type EarlyAccessJoinRequest = { action: "join"; programId: string; consentVersion: string; allowContact: boolean; requestId: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const isTime = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v));
const isTimeOrNull = (v: unknown): v is string | null => v === null || isTime(v);
const isCount = (v: unknown, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max;
const isCountOrNull = (v: unknown, max: number): v is number | null => v === null || isCount(v, max);
const oneOf = <T extends string>(v: unknown, list: readonly T[]): v is T => typeof v === "string" && (list as readonly string[]).includes(v);

const MEMBER_STATUSES = ["active", "waitlist", "withdrawn", "removed"] as const;
const PROGRAM_STATES = ["upcoming", "open", "ended", "closed"] as const;
const JOIN_RESULTS = ["active", "waitlist", "blocked", "withdrawn", "removed"] as const;
const LEAVE_RESULTS = ["none", "withdrawn", "removed"] as const;

function parseMembership(v: unknown): EarlyAccessMembership | null | undefined {
  if (v === null) return null;
  if (!plain(v) || !oneOf(v.status, MEMBER_STATUSES) || !isTime(v.joined_at) || !isTimeOrNull(v.admitted_at) || !isTimeOrNull(v.ended_at)
    || typeof v.allow_contact !== "boolean" || typeof v.consent_version !== "string" || !isCountOrNull(v.waitlist_position, 100000)) return undefined;
  if ((v.status === "waitlist") !== (v.waitlist_position !== null)) return undefined;
  return { status: v.status, joinedAt: v.joined_at, admittedAt: v.admitted_at, endedAt: v.ended_at, allowContact: v.allow_contact,
    consentVersion: v.consent_version, waitlistPosition: v.waitlist_position };
}

function parseProgram(v: unknown): EarlyAccessProgramView | null {
  if (!plain(v) || !isUuid(v.id) || typeof v.key !== "string" || typeof v.title !== "string" || v.feature_key !== "chut_assistant"
    || !oneOf(v.state, PROGRAM_STATES) || !isTime(v.opens_at) || !isTime(v.closes_at) || !isCount(v.capacity, 500)
    || !isCount(v.seats_left, 500) || typeof v.consent_text_version !== "string" || typeof v.blocked !== "boolean") return null;
  const membership = parseMembership(v.membership);
  if (membership === undefined) return null;
  return { id: v.id, key: v.key, title: v.title, featureKey: v.feature_key, state: v.state, opensAt: v.opens_at, closesAt: v.closes_at,
    capacity: v.capacity, seatsLeft: v.seats_left, consentTextVersion: v.consent_text_version, membership, blocked: v.blocked };
}

/** The `result` of action "status"; null when it is not exactly the contract (one bad programme drops the whole answer). */
export function parseEarlyAccessStatus(v: unknown): EarlyAccessStatus | null {
  if (!plain(v) || typeof v.email_confirmed !== "boolean" || !Array.isArray(v.programs) || v.programs.length > 200) return null;
  const programs: EarlyAccessProgramView[] = [];
  for (const item of v.programs) {
    const program = parseProgram(item);
    if (!program) return null;
    programs.push(program);
  }
  return { emailConfirmed: v.email_confirmed, programs };
}

export function parseEarlyAccessJoin(v: unknown): EarlyAccessJoinResult | null {
  if (!plain(v) || !oneOf(v.result, JOIN_RESULTS) || typeof v.repeat !== "boolean" || !isUuid(v.program_id)
    || !isCountOrNull(v.waitlist_position, 100000) || !isCountOrNull(v.seats_left, 500)) return null;
  return { result: v.result, repeat: v.repeat, programId: v.program_id, waitlistPosition: v.waitlist_position, seatsLeft: v.seats_left };
}

export function parseEarlyAccessLeave(v: unknown): EarlyAccessLeaveResult | null {
  if (!plain(v) || !oneOf(v.result, LEAVE_RESULTS) || typeof v.repeat !== "boolean" || !isUuid(v.program_id)) return null;
  return { result: v.result, repeat: v.repeat, programId: v.program_id };
}

const CONTACT_RESULTS = ["updated", "unchanged"] as const;
export function parseEarlyAccessContact(v: unknown): EarlyAccessContactResult | null {
  if (!plain(v) || !oneOf(v.result, CONTACT_RESULTS) || !isUuid(v.program_id) || typeof v.allow_contact !== "boolean") return null;
  return { result: v.result, programId: v.program_id, allowContact: v.allow_contact };
}

/** A named error code from a failed answer; anything unnamed is "unavailable". */
export function earlyAccessErrorOf(body: unknown): EarlyAccessError {
  const code = plain(body) ? body.error : undefined;
  return typeof code === "string" && Object.prototype.hasOwnProperty.call(EARLY_ACCESS_ERRORS, code) ? code as EarlyAccessError : "unavailable";
}

/** Builds a join with a fresh request id. Keep it and pass it again to `join` on a retry. */
export function newEarlyAccessJoin(programId: string, consentVersion: string, allowContact: boolean): EarlyAccessJoinRequest {
  return { action: "join", programId, consentVersion, allowContact, requestId: newId() };
}

export function createEarlyAccessClient(invoke: EarlyAccessInvoke) {
  async function call<T>(body: Record<string, unknown>, parse: (v: unknown) => T | null): Promise<EarlyAccessAnswer<T>> {
    let answer: { status: number; body: unknown };
    try {
      answer = await invoke(body);
    } catch {
      return { ok: false, error: "unavailable", status: 0 };
    }
    if (answer.status === 200) {
      const value = plain(answer.body) ? parse(answer.body.result) : null;
      return value === null ? { ok: false, error: "unavailable", status: 200 } : { ok: true, value };
    }
    return { ok: false, error: earlyAccessErrorOf(answer.body), status: answer.status };
  }
  return {
    status: () => call({ action: "status" }, parseEarlyAccessStatus),
    join: (request: EarlyAccessJoinRequest) => call({ ...request }, parseEarlyAccessJoin),
    withdraw: (programId: string) => call({ action: "withdraw", programId }, parseEarlyAccessLeave),
    leaveWaitlist: (programId: string) => call({ action: "leave_waitlist", programId }, parseEarlyAccessLeave),
    /** Change the contact consent of one's own active or waiting membership; the seat is kept. */
    setContact: (programId: string, allowContact: boolean) => call({ action: "set_contact", programId, allowContact }, parseEarlyAccessContact),
  };
}

type FunctionsClient = {
  functions: { invoke(name: string, options: { body: Record<string, unknown> }): Promise<{ data: unknown; error: unknown }> };
};

/** Adapts a Supabase client (account-bound, signed in) to `invoke`. Never throws; no answer is status 0. */
export function supabaseEarlyAccessInvoke(client: FunctionsClient): EarlyAccessInvoke {
  return async body => {
    try {
      const { data, error } = await client.functions.invoke(EARLY_ACCESS_FUNCTION, { body });
      if (!error) return { status: 200, body: data };
      const response = (error as { context?: unknown }).context;
      if (typeof Response !== "undefined" && response instanceof Response) {
        let parsed: unknown = null;
        try { parsed = await response.json(); } catch { parsed = null; }
        return { status: response.status, body: parsed };
      }
      return { status: 0, body: null };
    } catch {
      return { status: 0, body: null };
    }
  };
}

/**
 * DRAFT — NOT Owner-approved copy ("chưa chốt"). Working Vietnamese lines for the UI agent to review on the design canvas; do not
 * ship them as final text. Only the codes a learner can meet are listed; any other code falls back to `unavailable`.
 */
export const EARLY_ACCESS_MESSAGES_VI_DRAFT: Partial<Record<EarlyAccessError, string>> = {
  email_not_confirmed: "Bạn cần xác minh email trước khi đăng ký.",
  program_not_open: "Đợt dùng thử này hiện không nhận đăng ký.",
  program_not_found: "Không tìm thấy đợt dùng thử này.",
  consent_version_mismatch: "Điều khoản tham gia vừa được cập nhật. Bạn xem lại rồi đăng ký nhé.",
  membership_changed: "Trạng thái của bạn vừa thay đổi. Bạn tải lại để xem nhé.",
  member_not_live: "Bạn không còn trong đợt dùng thử này.",
  authentication_required: "Bạn cần đăng nhập để tiếp tục.",
  account_blocked: "Tài khoản này hiện không dùng được tính năng này.",
  unavailable: "Chưa kết nối được. Bạn thử lại sau nhé.",
};
